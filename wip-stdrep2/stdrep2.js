
// ══════════════════════════════════════════════════════════════════════════
// STANDARD REPORTS — SECOND SET
// EBS, Immunization (EPI), HIA 1 & 2, Malaria MRR, Complaints, ECD activities,
// MYCIN nutrition, Malnutrition outcomes, CBV register, CHW register, Stock.
// ══════════════════════════════════════════════════════════════════════════

function srSnapshotNote(){
  return '<div style="background:var(--teal-l,#e8f5f0);border-radius:8px;padding:9px 12px;font-size:12.5px;margin-bottom:6px">This report shows the position <b>as at today (' + srFmt(srToday()) + ')</b>, so there is no period to choose.</div>';
}
function srMonthsIn(p){
  if(!p.from || !p.to) return [];
  const out = []; let y = parseInt(p.from.slice(0,4),10), m = parseInt(p.from.slice(5,7),10);
  const ey = parseInt(p.to.slice(0,4),10), em = parseInt(p.to.slice(5,7),10);
  while((y < ey || (y === ey && m <= em)) && out.length < 36){ out.push(y + '-' + srPad(m)); m++; if(m > 12){ m = 1; y++; } }
  return out;
}
// Same week-to-date rule the platform's disease register uses: week N starts on 1 January + (N-1) x 7 days
function srWeekStart(year, week){
  const d = new Date(parseInt(year,10), 0, 1 + (parseInt(week,10) - 1) * 7);
  return d.getFullYear() + '-' + srPad(d.getMonth() + 1) + '-' + srPad(d.getDate());
}
function srDaysBetween(a, b){ return Math.round((new Date(srNorm(b)) - new Date(srNorm(a))) / 86400000); }

// ══ EBS — EVENT-BASED SURVEILLANCE ═══════════════════════════════════════
STDREP.ebs = {
  short:'event-based surveillance', title:'EVENT-BASED SURVEILLANCE (EBS) REPORT',
  purpose:'This report presents the signals and rumours of public health events picked up through event-based surveillance in the catchment area, their verification status, and the cases and deaths associated with them.',
  build: function(p){
    const rows = DB.get('ebs').filter(function(r){ return srIn(r.date, p); }).sort(srByDate);
    if(!rows.length) return { empty:true };
    const catOf = function(r){ return (r.cat === 'Other' && r.catOther) ? r.catOther : r.cat; };
    const ver = rows.filter(function(r){ return r.verified === 'Verified'; });
    const pend = rows.filter(function(r){ return !r.verified || r.verified === 'Pending'; });
    const dis = rows.filter(function(r){ return r.verified === 'Dismissed'; });
    const cases = srSum(rows, 'cases'), deaths = srSum(rows, 'deaths');
    const figures = [
      { label:'Signals reported', value:rows.length },
      { label:'Verified', value:ver.length, tone:'good' },
      { label:'Awaiting verification', value:pend.length, tone:pend.length ? 'warn' : 'good' },
      { label:'Dismissed', value:dis.length },
      { label:'Cases / deaths', value:cases + ' / ' + deaths, tone:deaths ? 'bad' : 'info' }
    ];
    const byC = {}; rows.forEach(function(r){ const k = catOf(r) || 'Not specified'; const o = byC[k] || (byC[k] = { n:0, v:0, pe:0, c:0, d:0 }); o.n++; if(r.verified === 'Verified') o.v++; if(!r.verified || r.verified === 'Pending') o.pe++; o.c += srNum(r.cases); o.d += srNum(r.deaths); });
    const tables = [{ title:'Signals by category', head:['Category','Signals','Verified','Pending','Cases','Deaths'], align:['l','c','c','c','c','c'],
      rows:Object.keys(byC).sort().map(function(k){ const o = byC[k]; return [k, o.n, o.v, o.pe, o.c, o.d]; }) }];
    tables.push({ title:'Register of signals', head:['Date','Category','Source','Location','Cases','Deaths','Status','Description'], align:['l','l','l','l','c','c','l','l'], small:true,
      rows:rows.map(function(r){ return [srFmt(r.date), catOf(r) || '—', r.source || '—', r.loc || '—', srHas(r.cases) ? r.cases : '—', srHas(r.deaths) ? r.deaths : '—', r.verified || 'Pending', r.desc || '—']; }) });
    const findings = [];
    findings.push(srPlural(rows.length, 'signal was', 'signals were') + ' captured: ' + ver.length + ' verified, ' + dis.length + ' dismissed and ' + pend.length + ' still awaiting verification.');
    if(pend.length) findings.push('Signals awaiting verification: ' + srJoin(pend.map(function(r){ return (catOf(r) || 'unspecified') + (r.loc ? ' at ' + r.loc : '') + ' (' + srFmt(r.date) + ')'; })) + '.');
    if(cases || deaths) findings.push('The signals were associated with ' + cases + ' reported case(s) and ' + deaths + ' death(s).');
    const top = srGroup(rows, catOf)[0];
    if(top) findings.push('The most frequent category was ' + top[0] + ' (' + top[1] + ').');
    const suggest = [];
    if(pend.length) suggest.push('Verify all pending signals promptly and update their status in the platform.');
    if(ver.length) suggest.push('Report verified signals to the District Health Office and follow up the response.');
    suggest.push('Continue to encourage community members and CBVs to report unusual health events.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ IMMUNIZATION (EPI) ═══════════════════════════════════════════════════
var SR_EPI_COV = [['BCG','bcg'],['OPV 1','opv1'],['OPV 3','opv3'],['Penta 1','p1'],['Penta 3','p3'],['PCV 1','pcv1'],['PCV 3','pcv3'],['Rota 1','rota1'],['Rota 3','rota3'],['IPV 1','ipv1'],['MR 1','m1']];
var SR_EPI_OTHER = [['OPV 0','opv0'],['OPV 2','opv2'],['Penta 2','p2'],['PCV 2','pcv2'],['Rota 2','rota2'],['IPV 2','ipv2'],['MR 2','m2'],['MaV 1','mav1'],['MaV 2','mav2'],['MaV 3','mav3'],['MaV 4','mav4'],['Yellow fever','yf'],['Vitamin A','vita'],['TT','tt'],['HPV 1','hpv1'],['HPV 2','hpv2']];
function srCovRating(p){ return p === null ? '—' : (p >= 90 ? 'Good' : (p >= 80 ? 'Fair' : 'Low')); }
STDREP.epi = {
  short:'immunization', title:'IMMUNIZATION (EPI) PERFORMANCE REPORT',
  purpose:'This report presents immunization performance for children under one year: doses given, coverage against the target population, drop-out between doses, and the other vaccines and supplements administered.',
  build: function(p){
    const rows = DB.get('epi').filter(function(r){ return srIn(r.period, p); }).sort(function(a, b){ return String(a.period).localeCompare(String(b.period)); });
    if(!rows.length) return { empty:true };
    const target = srSum(rows, 'target');
    const d = function(k){ return srSum(rows, k); };
    const cov = function(k){ return srPct(d(k), target); };
    const p1 = d('p1'), p3 = d('p3');
    const drop = p1 > 0 ? Math.round((p1 - p3) / p1 * 100) : null;
    const figures = [
      { label:'Months reported', value:rows.length },
      { label:'Under-1 target', value:target },
      { label:'Penta 1 coverage', value:srPctTxt(p1, target), tone:srTone(cov('p1'), 90, 80) },
      { label:'Penta 3 coverage', value:srPctTxt(p3, target), tone:srTone(cov('p3'), 90, 80) },
      { label:'MR 1 coverage', value:srPctTxt(d('m1'), target), tone:srTone(cov('m1'), 90, 80) },
      { label:'Penta 1 to 3 drop-out', value:drop === null ? '—' : drop + '%', tone:drop === null ? 'info' : (drop <= 10 ? 'good' : (drop <= 20 ? 'warn' : 'bad')) }
    ];
    const tables = [{ title:'Coverage for children under 1 year', head:['Antigen','Doses given','Target','Coverage','Rating'], align:['l','c','c','c','c'],
      rows:SR_EPI_COV.map(function(a){ const c = cov(a[1]); return [a[0], d(a[1]), target || '—', c === null ? '—' : c + '%', srCovRating(c)]; }),
      note:'Target = the sum of the monthly under-1 targets entered for the period. Rating: Good 90% and above, Fair 80–89%, Low below 80%.' }];
    const other = SR_EPI_OTHER.filter(function(a){ return d(a[1]) > 0; });
    if(other.length) tables.push({ title:'Other vaccines and supplements given', head:['Vaccine / supplement','Doses given'], align:['l','c'], rows:other.map(function(a){ return [a[0], d(a[1])]; }) });
    if(rows.length > 1) tables.push({ title:'Monthly trend', head:['Month','Target','BCG','Penta 1','Penta 3','MR 1'], align:['l','c','c','c','c','c'],
      rows:rows.map(function(r){ const t = srNum(r.target); const f = function(k){ return srNum(r[k]) + (t ? ' (' + srPct(srNum(r[k]), t) + '%)' : ''); }; return [String(r.period), t || '—', f('bcg'), f('p1'), f('p3'), f('m1')]; }) });
    const findings = [];
    findings.push('Coverage for the period was: Penta 1 ' + srPctTxt(p1, target) + ', Penta 3 ' + srPctTxt(p3, target) + ' and MR 1 ' + srPctTxt(d('m1'), target) + ' against a target of ' + target + ' children.');
    const low = SR_EPI_COV.filter(function(a){ const c = cov(a[1]); return c !== null && c < 80; });
    if(low.length) findings.push('Antigens with coverage below 80%: ' + srJoin(low.map(function(a){ return a[0] + ' (' + cov(a[1]) + '%)'; })) + '.');
    else if(target) findings.push('All antigens for children under 1 year reached at least 80% coverage.');
    if(drop !== null) findings.push('The drop-out rate between Penta 1 and Penta 3 was ' + drop + '%' + (drop > 10 ? ', which is above the 10% acceptable limit.' : ', which is within the 10% acceptable limit.'));
    const unreached = target ? Math.max(target - p1, 0) : 0;
    if(unreached) findings.push('About ' + unreached + ' child(ren) in the target population did not receive Penta 1.');
    const suggest = [];
    if(low.length) suggest.push('Intensify outreach and community mobilisation to improve coverage of the low-performing antigens.');
    if(drop !== null && drop > 10) suggest.push('Trace and vaccinate children who started but did not complete the Penta series, using the defaulter list.');
    if(unreached) suggest.push('Identify and reach children who have not been vaccinated, working with CBVs and CHWs.');
    suggest.push('Review immunization registers against tally sheets each month to confirm data quality.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ HIA 1 AND HIA 2 ══════════════════════════════════════════════════════
STDREP.hia = {
  short:'HIA', title:'HEALTH INFORMATION AGGREGATION (HIA 1 AND HIA 2) REPORT',
  purpose:'This report presents the facility totals reported on HIA 1 (OPD attendance, admissions, deliveries and deaths) and the submission status of the HIA 1 and HIA 2 returns for the period.',
  build: function(p){
    const h1 = DB.get('hia1').filter(function(r){ return srIn(r.period, p); }).sort(function(a, b){ return String(a.period).localeCompare(String(b.period)); });
    const h2 = DB.get('hia2').filter(function(r){ return srIn(r.period, p); }).sort(function(a, b){ return String(a.period).localeCompare(String(b.period)); });
    if(!h1.length && !h2.length) return { empty:true };
    const months = srMonthsIn(p);
    const have1 = {}, have2 = {}; h1.forEach(function(r){ have1[String(r.period).slice(0,7)] = 1; }); h2.forEach(function(r){ have2[String(r.period).slice(0,7)] = 1; });
    const miss1 = months.filter(function(m){ return !have1[m]; }), miss2 = months.filter(function(m){ return !have2[m]; });
    const monthName = function(m){ const x = m.split('-'); return SR_MONTHS[parseInt(x[1],10) - 1] + ' ' + x[0]; };
    const opd = srSum(h1, 'opd'), inp = srSum(h1, 'inpat'), del = srSum(h1, 'deliveries'), dth = srSum(h1, 'deaths'), mat = srSum(h1, 'maternal');
    const figures = [
      { label:'HIA 1 returns', value:h1.length + (months.length ? ' of ' + months.length : ''), tone:miss1.length ? 'warn' : 'good' },
      { label:'HIA 2 returns', value:h2.length + (months.length ? ' of ' + months.length : ''), tone:miss2.length ? 'warn' : 'good' },
      { label:'OPD attendance', value:opd },
      { label:'Inpatient admissions', value:inp },
      { label:'Deliveries', value:del },
      { label:'Deaths (maternal)', value:dth + ' (' + mat + ')', tone:(dth || mat) ? 'bad' : 'good' }
    ];
    const tables = [];
    if(h1.length) tables.push({ title:'HIA 1 monthly summary', head:['Period','Prepared by','OPD attendance','Inpatients','Deliveries','Deaths','Maternal deaths','Top diseases'], align:['l','l','c','c','c','c','c','l'], small:true,
      rows:h1.map(function(r){ return [String(r.period), r.preparer || '—', srNum(r.opd), srNum(r.inpat), srNum(r.deliveries), srNum(r.deaths), srNum(r.maternal), r.diseases || '—']; }) });
    if(h2.length) tables.push({ title:'HIA 2 submissions', head:['Period','Submitted by'], align:['l','l'], rows:h2.map(function(r){ return [String(r.period), r.submitter || '—']; }) });
    const findings = [];
    if(h1.length) findings.push('HIA 1 totals for the period: ' + opd + ' OPD attendances, ' + inp + ' inpatient admissions, ' + del + ' deliveries and ' + dth + ' deaths (' + mat + ' maternal).');
    if(months.length){
      findings.push(miss1.length ? 'HIA 1 has not been recorded for: ' + srJoin(miss1.map(monthName)) + '.' : 'HIA 1 was submitted for every month in the period.');
      findings.push(miss2.length ? 'HIA 2 has not been recorded for: ' + srJoin(miss2.map(monthName)) + '.' : 'HIA 2 was submitted for every month in the period.');
    }
    if(mat) findings.push(srPlural(mat, 'maternal death was', 'maternal deaths were') + ' reported and should be followed up through the maternal death review process.');
    findings.push('Note: in this platform HIA 2 records only the period and who submitted it, so no HIA 2 service figures are shown here.');
    const suggest = [];
    if(miss1.length || miss2.length) suggest.push('Submit the outstanding HIA returns and record the submission in the platform.');
    if(mat) suggest.push('Conduct maternal death reviews for all maternal deaths reported.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ MALARIA (MRR) ════════════════════════════════════════════════════════
STDREP.mrr = {
  short:'malaria', title:'MALARIA WEEKLY REPORT SUMMARY',
  purpose:'This report summarises the weekly malaria returns for the period: OPD attendance, testing, confirmed cases, the age distribution of positive cases, and the stock of antimalarials and rapid diagnostic tests.',
  build: function(p){
    const rows = DB.get('mrr').map(function(r){ return { r:r, start:srWeekStart(r.year, r.week) }; })
      .filter(function(x){ return x.r.year && x.r.week && srIn(x.start, p); })
      .sort(function(a, b){ return a.start.localeCompare(b.start); });
    if(!rows.length) return { empty:true };
    const R = rows.map(function(x){ return x.r; });
    const tested = srSum(R, 'rdtTested') + srSum(R, 'microTested'), pos = srSum(R, 'rdtPos') + srSum(R, 'microPos');
    const u5 = srSum(R, 'posU5'), o5 = srSum(R, 'posO5'), trav = srSum(R, 'travelled');
    const tpr = srPct(pos, tested);
    const figures = [
      { label:'Weeks reported', value:rows.length },
      { label:'OPD attendance', value:srSum(R, 'opd') },
      { label:'Tested', value:tested },
      { label:'Confirmed positive', value:pos, tone:pos ? 'warn' : 'good' },
      { label:'Test positivity', value:tpr === null ? '—' : tpr + '%', tone:tpr === null ? 'info' : (tpr >= 50 ? 'bad' : (tpr >= 30 ? 'warn' : 'good')) },
      { label:'Positive under 5', value:srPctTxt(u5, u5 + o5), sub:u5 + ' of ' + (u5 + o5) }
    ];
    const tables = [{ title:'Weekly summary', head:['Week','Starts','Reporter','OPD','Clinical','Tested','Positive','Positivity','< 5 yrs','≥ 5 yrs'], align:['l','l','l','c','c','c','c','c','c','c'], small:true,
      rows:rows.map(function(x){ const r = x.r; const t = srNum(r.rdtTested) + srNum(r.microTested), ps = srNum(r.rdtPos) + srNum(r.microPos); return ['Wk ' + r.week + ', ' + r.year, srFmt(x.start), r.reporter || '—', srNum(r.opd), srNum(r.clinical), t, ps, srPctTxt(ps, t), srNum(r.posU5), srNum(r.posO5)]; }) }];
    const last = R[R.length - 1];
    tables.push({ title:'Stock balances at the end of the latest week (Wk ' + last.week + ', ' + last.year + ')', head:['Item','Balance'], align:['l','c'],
      rows:[['ACT 6s', last.act6Bal], ['ACT 12s', last.act12Bal], ['ACT 18s', last.act18Bal], ['ACT 24s', last.act24Bal], ['RDTs', last.rdtBal]].map(function(a){ return [a[0], srHas(a[1]) ? a[1] : '—']; }) });
    const findings = [];
    findings.push(srPlural(rows.length, 'weekly return was', 'weekly returns were') + ' recorded. ' + tested + ' people were tested and ' + pos + ' were confirmed positive (test positivity ' + srPctTxt(pos, tested) + ').');
    const peak = rows.map(function(x){ const t = srNum(x.r.rdtTested) + srNum(x.r.microTested), ps = srNum(x.r.rdtPos) + srNum(x.r.microPos); return { w:x.r, ps:ps }; }).sort(function(a, b){ return b.ps - a.ps; })[0];
    if(peak && peak.ps > 0 && rows.length > 1) findings.push('The highest number of confirmed cases was in week ' + peak.w.week + ' (' + peak.ps + ').');
    if(u5 + o5) findings.push(u5 + ' of ' + (u5 + o5) + ' positive cases (' + srPctTxt(u5, u5 + o5) + ') were children under 5 years.');
    if(trav) findings.push(srPlural(trav, 'positive case') + ' had a history of travel.');
    const out = [['ACT 6s', last.act6Bal], ['ACT 12s', last.act12Bal], ['ACT 18s', last.act18Bal], ['ACT 24s', last.act24Bal], ['RDTs', last.rdtBal]].filter(function(a){ return srHas(a[1]) && srNum(a[1]) <= 0; });
    if(out.length) findings.push('Stock-out at the end of the latest week: ' + srJoin(out.map(function(a){ return a[0]; })) + '.');
    const suggest = [];
    if(out.length) suggest.push('Request emergency resupply of the items that are out of stock.');
    if(tpr !== null && tpr >= 30) suggest.push('Intensify malaria prevention and early-treatment messages in the community, and check that bed nets are in use.');
    suggest.push('Continue to test all suspected malaria cases before treatment.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ COMPLAINT REGISTER ═══════════════════════════════════════════════════
STDREP.complaints = {
  short:'complaints', title:'COMMUNITY COMPLAINTS REPORT',
  purpose:'This report presents the environmental health complaints received from the community, the action taken on them and the extent to which they have been resolved. Complainants are not named in this report.',
  build: function(p){
    const rows = DB.get('complaints').filter(function(r){ return srIn(r.date, p); }).sort(srByDate);
    if(!rows.length) return { empty:true };
    const res = rows.filter(function(r){ return r.status === 'Resolved'; });
    const open = rows.filter(function(r){ return r.status !== 'Resolved'; });
    const days = res.filter(function(r){ return r.date && r.resolved; }).map(function(r){ return srDaysBetween(r.date, r.resolved); }).filter(function(n){ return n >= 0; });
    const avg = days.length ? Math.round(days.reduce(function(s, n){ return s + n; }, 0) / days.length) : null;
    const rr = srPct(res.length, rows.length);
    const figures = [
      { label:'Complaints received', value:rows.length },
      { label:'Resolved', value:res.length, tone:'good' },
      { label:'Open / in progress', value:open.length, tone:open.length ? 'warn' : 'good' },
      { label:'Resolution rate', value:rr === null ? '—' : rr + '%', tone:srTone(rr, 80, 50) },
      { label:'Average days to resolve', value:avg === null ? '—' : avg }
    ];
    const byN = {}; rows.forEach(function(r){ const k = r.nature || 'Not specified'; const o = byN[k] || (byN[k] = { n:0, r:0 }); o.n++; if(r.status === 'Resolved') o.r++; });
    const tables = [{ title:'Complaints by nature', head:['Nature of complaint','Received','Resolved','Outstanding'], align:['l','c','c','c'],
      rows:Object.keys(byN).sort(function(a, b){ return byN[b].n - byN[a].n; }).map(function(k){ return [k, byN[k].n, byN[k].r, byN[k].n - byN[k].r]; }) }];
    const byZ = {}; rows.forEach(function(r){ const k = r.zone || r.village || 'Not specified'; byZ[k] = (byZ[k] || 0) + 1; });
    tables.push({ title:'Complaints by zone', head:['Zone','Complaints'], align:['l','c'], rows:Object.keys(byZ).sort(function(a, b){ return byZ[b] - byZ[a]; }).map(function(k){ return [k, byZ[k]]; }) });
    if(open.length) tables.push({ title:'Complaints not yet resolved', head:['Date','Village','Nature','Details','Action taken','Status'], align:['l','l','l','l','l','l'], small:true,
      rows:open.map(function(r){ return [srFmt(r.date), r.village || '—', r.nature || '—', r.details || '—', r.action || '—', r.status || '—']; }) });
    const findings = [];
    findings.push(srPlural(rows.length, 'complaint was', 'complaints were') + ' received; ' + res.length + ' (' + srPctTxt(res.length, rows.length) + ') have been resolved and ' + open.length + ' remain open or in progress.');
    if(avg !== null) findings.push('Resolved complaints took an average of ' + avg + ' day(s) to close.');
    const top = srGroup(rows, function(r){ return r.nature; })[0];
    if(top) findings.push('The most common complaint was ' + top[0] + ' (' + top[1] + ').');
    const suggest = [];
    if(open.length) suggest.push('Follow up the outstanding complaints and record the action taken and date resolved.');
    suggest.push('Feed back to complainants on the outcome of their complaints.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ ECD ACTIVITIES ═══════════════════════════════════════════════════════
STDREP.ecd = {
  short:'ECD activities', title:'EARLY CHILDHOOD DEVELOPMENT (ECD) ACTIVITIES REPORT',
  purpose:'This report presents the early childhood development sessions and community activities carried out, the children and caregivers reached, growth monitoring and the referrals made.',
  build: function(p){
    const rows = DB.get('ecd').filter(function(r){ return srIn(r.date, p); }).sort(srByDate);
    if(!rows.length) return { empty:true };
    const done = rows.filter(function(r){ return r.status === 'Completed'; });
    const plan = rows.filter(function(r){ return r.status === 'Planned'; });
    const canc = rows.filter(function(r){ return r.status === 'Cancelled'; });
    const ch = srSum(done, 'children'), cg = srSum(done, 'caregivers'), wg = srSum(done, 'weighed'), rf = srSum(done, 'referred');
    const figures = [
      { label:'Sessions held', value:done.length, tone:'good' },
      { label:'Children reached', value:ch },
      { label:'Caregivers reached', value:cg },
      { label:'Children weighed', value:wg, sub:srPctTxt(wg, ch) + ' of children' },
      { label:'Children referred', value:rf, tone:rf ? 'warn' : 'info' }
    ];
    const byT = {}; done.forEach(function(r){ const k = r.type || 'Not specified'; const o = byT[k] || (byT[k] = { n:0, c:0, g:0 }); o.n++; o.c += srNum(r.children); o.g += srNum(r.caregivers); });
    const tables = [{ title:'Sessions by type of activity', head:['Activity','Sessions','Children','Caregivers'], align:['l','c','c','c'],
      rows:Object.keys(byT).sort().map(function(k){ return [k, byT[k].n, byT[k].c, byT[k].g]; }) }];
    const byV = {}; done.forEach(function(r){ const k = r.village || 'Not specified'; const o = byV[k] || (byV[k] = { n:0, c:0, g:0 }); o.n++; o.c += srNum(r.children); o.g += srNum(r.caregivers); });
    tables.push({ title:'Sessions by village', head:['Village','Sessions','Children','Caregivers'], align:['l','c','c','c'],
      rows:Object.keys(byV).sort().map(function(k){ return [k, byV[k].n, byV[k].c, byV[k].g]; }) });
    tables.push({ title:'Register of activities', head:['Date','Activity','Village','Facilitator','Children','Caregivers','Weighed','Referred','Status'], align:['l','l','l','l','c','c','c','c','l'], small:true,
      rows:rows.map(function(r){ return [srFmt(r.date), r.type || '—', r.village || '—', r.facilitator || '—', srHas(r.children) ? r.children : '—', srHas(r.caregivers) ? r.caregivers : '—', srHas(r.weighed) ? r.weighed : '—', srHas(r.referred) ? r.referred : '—', r.status || '—']; }) });
    const findings = [];
    findings.push(srPlural(done.length, 'ECD session was', 'ECD sessions were') + ' held, reaching ' + ch + ' children and ' + cg + ' caregivers.');
    if(ch) findings.push(wg + ' children (' + srPctTxt(wg, ch) + ') were weighed and ' + rf + ' were referred for further assessment or care.');
    if(plan.length || canc.length) findings.push((plan.length ? srPlural(plan.length, 'activity is', 'activities are') + ' still planned' : '') + (plan.length && canc.length ? ' and ' : '') + (canc.length ? srPlural(canc.length, 'was', 'were') + ' cancelled' : '') + '.');
    const topV = Object.keys(byV).sort(function(a, b){ return byV[b].n - byV[a].n; })[0];
    if(topV) findings.push('Most sessions were held in ' + topV + ' (' + byV[topV].n + ').');
    const suggest = [];
    if(plan.length) suggest.push('Carry out the planned activities and update their status.');
    if(canc.length) suggest.push('Reschedule the cancelled sessions and address the reasons they could not be held.');
    if(rf) suggest.push('Follow up the children referred to confirm they received the services.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ MYCIN NUTRITION ══════════════════════════════════════════════════════
STDREP.mycin = {
  short:'MYCIN nutrition', title:'MYCIN NUTRITION COUNSELLING REPORT',
  purpose:'This report presents the caregivers registered for MYCIN nutrition counselling, the counselling and growth-monitoring sessions held, the nutritional status of the children seen, and the referrals and follow-ups.',
  build: function(p){
    const reg = DB.get('mycin_reg').filter(function(r){ return srIn(r.date, p); }).sort(srByDate);
    const ses = DB.get('mycin_sess').filter(function(r){ return srIn(r.date, p); }).sort(srByDate);
    if(!reg.length && !ses.length) return { empty:true };
    const today = srToday();
    const isSAM = function(r){ return /\bSAM\b|severe/i.test(r.status || ''); };
    const isMAM = function(r){ return /\bMAM\b|moderate/i.test(r.status || ''); };
    const kids = {}; ses.forEach(function(r){ kids[(r.caregiver || '') + '|' + (r.child || '')] = 1; });
    const refd = ses.filter(function(r){ return /^Yes/i.test(r.referred || ''); });
    const figures = [
      { label:'Caregivers registered', value:reg.length },
      { label:'Counselling sessions', value:ses.length },
      { label:'Children seen', value:Object.keys(kids).length },
      { label:'Children with MAM', value:ses.filter(isMAM).length, tone:ses.filter(isMAM).length ? 'warn' : 'good' },
      { label:'Children with SAM', value:ses.filter(isSAM).length, tone:ses.filter(isSAM).length ? 'bad' : 'good' },
      { label:'Referred', value:refd.length }
    ];
    const tables = [];
    if(ses.length){
      tables.push({ title:'Sessions by type', head:['Session type','Sessions'], align:['l','c'], rows:srGroup(ses, function(r){ return r.sessionType; }) });
      tables.push({ title:'Nutritional status of children seen', head:['Status','Sessions'], align:['l','c'], rows:srGroup(ses, function(r){ return r.status; }) });
      tables.push({ title:'Sessions by village', head:['Village','Sessions'], align:['l','c'], rows:srGroup(ses, function(r){ return r.village; }) });
      // follow-ups whose date has passed with no later session for the same child
      const due = ses.filter(function(s){
        if(!s.followup || srNorm(s.followup) > today) return false;
        return !DB.get('mycin_sess').some(function(o){ return o !== s && (o.caregiver || '') === (s.caregiver || '') && (o.child || '') === (s.child || '') && srNorm(o.date) >= srNorm(s.followup); });
      });
      if(due.length) tables.push({ title:'Follow-ups overdue (no later session recorded)', head:['Caregiver','Child','Village','Follow-up date','Status at last visit'], align:['l','l','l','l','l'],
        rows:due.map(function(s){ return [s.caregiver || '—', s.child || '—', s.village || '—', srFmt(s.followup), s.status || '—']; }) });
    }
    if(reg.length) tables.push({ title:'Caregivers registered in the period', head:['Date','Caregiver','Type','Village','Child','Sex'], align:['l','l','l','l','l','l'], small:true,
      rows:reg.map(function(r){ return [srFmt(r.date), r.name || '—', r.type || '—', r.village || '—', r.child || '—', r.sex || '—']; }) });
    const findings = [];
    findings.push(reg.length + ' caregiver(s) were registered and ' + ses.length + ' counselling session(s) held, reaching ' + Object.keys(kids).length + ' child(ren).');
    if(ses.length) findings.push(ses.filter(isSAM).length + ' session(s) involved a child with SAM and ' + ses.filter(isMAM).length + ' a child with MAM; ' + refd.length + ' referral(s) were made.');
    const overdueN = ses.filter(function(s){ return s.followup && srNorm(s.followup) <= today && !DB.get('mycin_sess').some(function(o){ return o !== s && (o.caregiver || '') === (s.caregiver || '') && (o.child || '') === (s.child || '') && srNorm(o.date) >= srNorm(s.followup); }); }).length;
    if(overdueN) findings.push(srPlural(overdueN, 'follow-up visit is', 'follow-up visits are') + ' overdue.');
    const suggest = [];
    if(overdueN) suggest.push('Trace the caregivers who missed their follow-up visits and review the children.');
    if(ses.filter(isSAM).length) suggest.push('Confirm that all children with SAM have been enrolled in treatment.');
    suggest.push('Continue counselling caregivers on infant and young child feeding.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ MALNUTRITION OUTCOMES (CMAM) ═════════════════════════════════════════
STDREP.outcomes = {
  short:'malnutrition outcome', title:'MALNUTRITION TREATMENT OUTCOMES REPORT',
  purpose:'This report presents the children admitted to and discharged from treatment for severe (SAM) and moderate (MAM) acute malnutrition, and the treatment outcomes measured against the minimum performance standards (cure rate above 75%, death rate below 10%, defaulter rate below 15%).',
  build: function(p){
    const all = DB.get('mal_outcomes');
    const EXIT = ['Cured','Defaulted','Non-Responder','Died'];
    const adm = all.filter(function(r){ return srIn(r.dateAdm, p); });
    const exits = all.filter(function(r){ return EXIT.indexOf(r.outcome) !== -1 && srIn(r.dateOut || r.dateAdm, p); });
    if(!adm.length && !exits.length) return { empty:true };
    const n = function(rows, o){ return rows.filter(function(r){ return r.outcome === o; }).length; };
    const cured = n(exits, 'Cured'), died = n(exits, 'Died'), def = n(exits, 'Defaulted'), nr = n(exits, 'Non-Responder');
    const cure = srPct(cured, exits.length), dr = srPct(died, exits.length), df = srPct(def, exits.length);
    const figures = [
      { label:'Admitted in period', value:adm.length },
      { label:'Discharged in period', value:exits.length },
      { label:'Cure rate', value:cure === null ? '—' : cure + '%', tone:cure === null ? 'info' : (cure > 75 ? 'good' : 'bad'), sub:'standard: above 75%' },
      { label:'Death rate', value:dr === null ? '—' : dr + '%', tone:dr === null ? 'info' : (dr < 10 ? 'good' : 'bad'), sub:'standard: below 10%' },
      { label:'Defaulter rate', value:df === null ? '—' : df + '%', tone:df === null ? 'info' : (df < 15 ? 'good' : 'bad'), sub:'standard: below 15%' }
    ];
    const row = function(cat){
      const a = adm.filter(function(r){ return r.category === cat; }), e = exits.filter(function(r){ return r.category === cat; });
      return [cat, a.length, e.length, n(e, 'Cured'), n(e, 'Died'), n(e, 'Defaulted'), n(e, 'Non-Responder'), srPctTxt(n(e, 'Cured'), e.length), srPctTxt(n(e, 'Died'), e.length), srPctTxt(n(e, 'Defaulted'), e.length)];
    };
    const tables = [{ title:'Outcomes by category', head:['Category','Admitted','Discharged','Cured','Died','Defaulted','Non-responder','Cure rate','Death rate','Defaulter rate'], align:['l','c','c','c','c','c','c','c','c','c'], small:true,
      rows:['SAM','MAM'].map(row).concat([['All', adm.length, exits.length, cured, died, def, nr, srPctTxt(cured, exits.length), srPctTxt(died, exits.length), srPctTxt(def, exits.length)]]) }];
    const still = all.filter(function(r){ return r.outcome === 'In treatment' || r.outcome === 'Admitted'; });
    if(still.length) tables.push({ title:'Children still in treatment', head:['Name','Category','Village','Admitted','MUAC at admission','Admitted to'], align:['l','l','l','l','c','l'], small:true,
      rows:still.map(function(r){ return [r.name || '—', r.category || '—', r.village || '—', srFmt(r.dateAdm), srHas(r.muacAdm) ? r.muacAdm : '—', r.admittedTo || '—']; }) });
    const bad = exits.filter(function(r){ return r.outcome === 'Died' || r.outcome === 'Defaulted' || r.outcome === 'Non-Responder'; });
    if(bad.length) tables.push({ title:'Children who died, defaulted or did not respond', head:['Name','Category','Village','Outcome','Date','Reason'], align:['l','l','l','l','l','l'], small:true,
      rows:bad.map(function(r){ return [r.name || '—', r.category || '—', r.village || '—', r.outcome, r.dateOut ? srFmt(r.dateOut) : '—', r.reason || '—']; }) });
    const stay = exits.filter(function(r){ return r.outcome === 'Cured' && srHas(r.weeks); });
    const findings = [];
    findings.push(adm.length + ' child(ren) were admitted and ' + exits.length + ' discharged in the period.');
    if(exits.length){
      findings.push('Of those discharged: ' + cured + ' cured (' + srPctTxt(cured, exits.length) + '), ' + died + ' died (' + srPctTxt(died, exits.length) + '), ' + def + ' defaulted (' + srPctTxt(def, exits.length) + ') and ' + nr + ' did not respond.');
      const miss = [];
      if(cure !== null && cure <= 75) miss.push('cure rate');
      if(dr !== null && dr >= 10) miss.push('death rate');
      if(df !== null && df >= 15) miss.push('defaulter rate');
      findings.push(miss.length ? 'The following did not meet the minimum standard: ' + srJoin(miss) + '.' : 'All three performance indicators met the minimum standards.');
    }
    if(stay.length) findings.push('Children who were cured stayed in treatment for an average of ' + (Math.round(stay.reduce(function(s, r){ return s + srNum(r.weeks); }, 0) / stay.length * 10) / 10) + ' weeks.');
    if(still.length) findings.push(srPlural(still.length, 'child is', 'children are') + ' still in treatment.');
    const suggest = [];
    if(df !== null && df >= 15) suggest.push('Trace defaulters through CBVs and CHWs, and address the reasons for defaulting such as distance and food insecurity.');
    if(dr !== null && dr >= 10) suggest.push('Review each death to identify what could have been done differently, and strengthen referral of complicated cases.');
    suggest.push('Review all children still in treatment against their expected discharge dates.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ CBV REGISTER (position as at today) ══════════════════════════════════
STDREP.cbv = {
  short:'CBV register', title:'COMMUNITY-BASED VOLUNTEERS (CBV) REGISTER REPORT', snapshot:true,
  purpose:'This report presents the Community-Based Volunteers registered in the catchment area, their distribution by zone and sex, and their status.',
  build: function(p){
    const rows = DB.get('cbv').slice().sort(function(a, b){ return String(a.zone || '').localeCompare(String(b.zone || '')) || String(a.name || '').localeCompare(String(b.name || '')); });
    if(!rows.length) return { empty:true };
    const act = rows.filter(function(r){ return r.status === 'Active'; });
    const ina = rows.filter(function(r){ return r.status === 'Inactive'; });
    const fem = rows.filter(function(r){ return /^f/i.test(r.sex || ''); }).length, mal = rows.filter(function(r){ return /^m/i.test(r.sex || ''); }).length;
    const noSup = act.filter(function(r){ return !r.supervisor; });
    const figures = [
      { label:'CBVs registered', value:rows.length },
      { label:'Active', value:act.length, tone:'good' },
      { label:'Inactive', value:ina.length, tone:ina.length ? 'warn' : 'good' },
      { label:'Female / Male', value:fem + ' / ' + mal },
      { label:'Active without supervisor', value:noSup.length, tone:noSup.length ? 'warn' : 'good' }
    ];
    const byZ = {}; rows.forEach(function(r){ const k = r.zone || 'Not specified'; const o = byZ[k] || (byZ[k] = { n:0, a:0, f:0, m:0 }); o.n++; if(r.status === 'Active') o.a++; if(/^f/i.test(r.sex || '')) o.f++; if(/^m/i.test(r.sex || '')) o.m++; });
    const tables = [{ title:'CBVs by zone', head:['Zone','Registered','Active','Female','Male'], align:['l','c','c','c','c'],
      rows:Object.keys(byZ).sort().map(function(k){ const o = byZ[k]; return [k, o.n, o.a, o.f, o.m]; }) },
      { title:'List of CBVs', head:['Name','Sex','Age','Zone','Phone','Supervisor','Registered','Status'], align:['l','c','c','l','l','l','l','l'], small:true,
        rows:rows.map(function(r){ return [r.name || '—', r.sex || '—', r.age || '—', r.zone || '—', r.phone || '—', r.supervisor || '—', r.date ? srFmt(r.date) : '—', r.status || '—']; }) }];
    const findings = [];
    findings.push(rows.length + ' CBVs are registered: ' + act.length + ' active and ' + ina.length + ' inactive (' + fem + ' female, ' + mal + ' male).');
    const zones = Object.keys(byZ).filter(function(k){ return byZ[k].a === 0; });
    if(zones.length) findings.push('There is no active CBV in: ' + srJoin(zones) + '.');
    if(noSup.length) findings.push(srPlural(noSup.length, 'active CBV has', 'active CBVs have') + ' no supervisor recorded.');
    const suggest = [];
    if(zones.length) suggest.push('Recruit and train CBVs for the zones that have none active.');
    if(ina.length) suggest.push('Follow up inactive CBVs to find out why, and replace them where necessary.');
    if(noSup.length) suggest.push('Assign a supervisor to every active CBV.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ CHW REGISTER AND ACTIVITIES ══════════════════════════════════════════
STDREP.chw = {
  short:'CHW', title:'COMMUNITY HEALTH WORKERS (CHW) REPORT',
  purpose:'This report presents the Community Health Workers in the catchment area, their activities reported for the period and the supervision they received.',
  build: function(p){
    const reg = DB.get('chw');
    const act = DB.get('chw_activities').filter(function(r){ return srIn(r.month, p); });
    const sup = DB.get('chw_supervision').filter(function(r){ return srIn(r.date, p); }).sort(srByDate);
    if(!reg.length && !act.length && !sup.length) return { empty:true };
    const active = reg.filter(function(r){ return r.status === 'Active'; });
    const scores = sup.filter(function(r){ return srHas(r.score); }).map(function(r){ return srNum(r.score); });
    const avg = scores.length ? Math.round(scores.reduce(function(s, n){ return s + n; }, 0) / scores.length) : null;
    const figures = [
      { label:'CHWs registered', value:reg.length, sub:active.length + ' active' },
      { label:'Activity reports', value:act.length },
      { label:'Household visits', value:srSum(act, 'hhVisits') },
      { label:'Referrals made', value:srSum(act, 'referrals') },
      { label:'Supervision visits', value:sup.length },
      { label:'Average supervision score', value:avg === null ? '—' : avg, tone:avg === null ? 'info' : srTone(avg, 80, 60) }
    ];
    const tables = [];
    if(reg.length){
      const byT = {}; reg.forEach(function(r){ const k = (r.type || 'Not specified') + '|' + (r.zone || 'Not specified'); const o = byT[k] || (byT[k] = { t:r.type || 'Not specified', z:r.zone || 'Not specified', n:0, a:0 }); o.n++; if(r.status === 'Active') o.a++; });
      tables.push({ title:'CHWs by type and zone (current register)', head:['Type','Zone','Registered','Active'], align:['l','l','c','c'],
        rows:Object.keys(byT).sort().map(function(k){ return [byT[k].t, byT[k].z, byT[k].n, byT[k].a]; }) });
    }
    if(act.length){
      const by = {}; act.forEach(function(r){ const k = r.chw || 'Not specified'; const o = by[k] || (by[k] = { hh:0, rf:0, hp:0, anc:0, gm:0, rdt:0, w:0, d:0, b:0 }); o.hh += srNum(r.hhVisits); o.rf += srNum(r.referrals); o.hp += srNum(r.hpSessions); o.anc += srNum(r.anc); o.gm += srNum(r.gm); o.rdt += srNum(r.rdt); o.w += srNum(r.wash); o.d += srNum(r.defaulters); o.b += srNum(r.births); });
      tables.push({ title:'Activities reported by each CHW', head:['CHW','HH visits','Referrals','Health talks','ANC','Growth monitoring','RDTs','WASH','Defaulters traced','Births'], align:['l','c','c','c','c','c','c','c','c','c'], small:true,
        rows:Object.keys(by).sort().map(function(k){ const o = by[k]; return [k, o.hh, o.rf, o.hp, o.anc, o.gm, o.rdt, o.w, o.d, o.b]; }) });
    }
    if(sup.length) tables.push({ title:'Supervision visits', head:['Date','CHW','Village','Supervisor','Score','Result','Findings'], align:['l','l','l','l','c','l','l'], small:true,
      rows:sup.map(function(r){ return [srFmt(r.date), r.chw || '—', r.village || '—', r.supervisor || '—', srHas(r.score) ? r.score : '—', r.status || '—', r.findings || '—']; }) });
    const today = srToday();
    const stale = active.filter(function(r){ return !r.lastSup || srDaysBetween(r.lastSup, today) > 90; });
    const findings = [];
    if(reg.length) findings.push(reg.length + ' CHWs are registered, of whom ' + active.length + ' are active.');
    if(act.length) findings.push(act.length + ' activity report(s) were submitted for the period: ' + srSum(act, 'hhVisits') + ' household visits, ' + srSum(act, 'referrals') + ' referrals and ' + srSum(act, 'hpSessions') + ' health talks.');
    if(sup.length) findings.push(srPlural(sup.length, 'supervision visit was', 'supervision visits were') + ' made' + (avg !== null ? ' with an average score of ' + avg : '') + '.');
    if(active.length && stale.length) findings.push(srPlural(stale.length, 'active CHW has', 'active CHWs have') + ' not been supervised in the last 90 days: ' + srJoin(stale.map(function(r){ return r.name; })) + '.');
    const suggest = [];
    if(stale.length) suggest.push('Schedule supervision for the CHWs who have not been supervised in the last 90 days.');
    const unsat = sup.filter(function(r){ return /unsatisfactory|needs/i.test(r.status || ''); });
    if(unsat.length) suggest.push('Provide on-the-job support and refresher training to the CHWs whose supervision needed improvement.');
    if(reg.length && act.length < active.length) suggest.push('Follow up the CHWs who did not submit an activity report for the period.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};

// ══ STOCK AND SUPPLIES ═══════════════════════════════════════════════════
STDREP.stock = {
  short:'stock', title:'STOCK AND SUPPLIES REPORT',
  purpose:'This report presents the current stock position of supplies held at the facility, items that need re-ordering or are expiring, and the movement of stock during the reporting period.',
  build: function(p){
    const items = DB.get('stock');
    const mv = DB.get('stock_movements').filter(function(r){ return srIn(r.date, p); }).sort(srByDate);
    if(!items.length && !mv.length) return { empty:true };
    const today = srToday();
    const soon = (function(){ const d = new Date(); d.setDate(d.getDate() + 90); return d.toISOString().slice(0, 10); })();
    const status = function(r){
      const out = [];
      if(srNum(r.qty) <= 0) out.push('Out of stock'); else if(srHas(r.minLevel) && srNum(r.qty) < srNum(r.minLevel)) out.push('Below minimum level');
      if(r.expiry){ const e = srNorm(r.expiry); if(e < today) out.push('Expired'); else if(e <= soon) out.push('Expires within 90 days'); }
      return out;
    };
    const flagged = items.map(function(r){ return { r:r, s:status(r) }; }).filter(function(x){ return x.s.length; });
    const outN = items.filter(function(r){ return srNum(r.qty) <= 0; }).length;
    const belowN = items.filter(function(r){ return srNum(r.qty) > 0 && srHas(r.minLevel) && srNum(r.qty) < srNum(r.minLevel); }).length;
    const expN = items.filter(function(r){ return r.expiry && srNorm(r.expiry) < today; }).length;
    const soonN = items.filter(function(r){ return r.expiry && srNorm(r.expiry) >= today && srNorm(r.expiry) <= soon; }).length;
    const figures = [
      { label:'Items tracked', value:items.length },
      { label:'Out of stock', value:outN, tone:outN ? 'bad' : 'good' },
      { label:'Below minimum level', value:belowN, tone:belowN ? 'warn' : 'good' },
      { label:'Expired', value:expN, tone:expN ? 'bad' : 'good' },
      { label:'Expiring in 90 days', value:soonN, tone:soonN ? 'warn' : 'good' },
      { label:'Stock movements', value:mv.length, sub:'in the period' }
    ];
    const tables = [];
    if(flagged.length) tables.push({ title:'Items needing attention (position as at ' + srFmt(today) + ')', head:['Item','Category','Quantity','Minimum level','Expiry','Issue'], align:['l','l','c','c','l','l'],
      rows:flagged.map(function(x){ const r = x.r; return [r.name || '—', r.category || '—', srNum(r.qty) + (r.unit ? ' ' + r.unit : ''), srHas(r.minLevel) ? r.minLevel : '—', r.expiry ? srFmt(r.expiry) : '—', x.s.join('; ')]; }) });
    if(mv.length){
      const by = {}; mv.forEach(function(r){ const k = r.item || 'Not specified'; const o = by[k] || (by[k] = { rec:0, iss:0, ret:0, exp:0, tr:0 }); const q = srNum(r.qty); const t = r.type || '';
        if(/received/i.test(t)) o.rec += q; else if(/issued/i.test(t)) o.iss += q; else if(/returned/i.test(t)) o.ret += q; else if(/expired|damaged/i.test(t)) o.exp += q; else if(/transferred/i.test(t)) o.tr += q; });
      tables.push({ title:'Stock movement during the period', head:['Item','Received','Issued','Returned','Expired / damaged','Transferred out'], align:['l','c','c','c','c','c'],
        rows:Object.keys(by).sort().map(function(k){ const o = by[k]; return [k, o.rec, o.iss, o.ret, o.exp, o.tr]; }) });
    }
    if(items.length) tables.push({ title:'Stock list', head:['Item','Category','Quantity','Minimum level','Expiry','Supplier'], align:['l','l','c','c','l','l'], small:true,
      rows:items.slice().sort(function(a, b){ return String(a.name || '').localeCompare(String(b.name || '')); }).map(function(r){ return [r.name || '—', r.category || '—', srNum(r.qty) + (r.unit ? ' ' + r.unit : ''), srHas(r.minLevel) ? r.minLevel : '—', r.expiry ? srFmt(r.expiry) : '—', r.supplier || '—']; }) });
    const findings = [];
    findings.push(items.length + ' items are tracked: ' + outN + ' out of stock, ' + belowN + ' below the minimum level, ' + expN + ' expired and ' + soonN + ' expiring within 90 days.');
    if(outN) findings.push('Out of stock: ' + srJoin(items.filter(function(r){ return srNum(r.qty) <= 0; }).map(function(r){ return r.name; })) + '.');
    if(expN) findings.push('Expired items still on the register: ' + srJoin(items.filter(function(r){ return r.expiry && srNorm(r.expiry) < today; }).map(function(r){ return r.name; })) + '.');
    if(mv.length){
      const recT = mv.filter(function(r){ return /received/i.test(r.type || ''); }).length, issT = mv.filter(function(r){ return /issued/i.test(r.type || ''); }).length, expT = mv.filter(function(r){ return /expired|damaged/i.test(r.type || ''); }).length;
      findings.push(srPlural(mv.length, 'stock movement was', 'stock movements were') + ' recorded in the period: ' + recT + ' receipt(s), ' + issT + ' issue(s) and ' + expT + ' written off as expired or damaged.');
    }
    const suggest = [];
    if(outN || belowN) suggest.push('Place orders for the items that are out of stock or below their minimum level.');
    if(expN) suggest.push('Remove expired items from use and dispose of them following the guidelines, and update the register.');
    if(soonN) suggest.push('Use items nearing expiry first, and consider redistributing surplus stock.');
    return { figures:figures, tables:tables, findings:findings, suggest:suggest };
  }
};
