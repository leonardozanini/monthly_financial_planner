// A source is stored once. Its scheduled payments are projected for each month.
const recurring = new Set(['weekly','monthly','annual']);
const dayMs = 86400000;
const parts = value => String(value).split('-').map(Number);
const utcDay = value => {const [y,m,d]=parts(value);return Date.UTC(y,m-1,d)/dayMs};
const dayKey = day => new Date(day*dayMs).toISOString().slice(0,10);
const monthIndex = value => {const [y,m]=parts(String(value).slice(0,7));return y*12+m-1};
function monthAt(index) {
  const y=Math.floor(index/12), m=index-y*12+1;
  return String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0');
}
function scheduledInMonth(source, month) {
  const anchor=source.expected_date;
  if(!anchor || !/^\d{4}-\d{2}$/.test(month))return [];
  const start=month+'-01', end=monthAt(monthIndex(month)+1)+'-01';
  const first=utcDay(start), last=utcDay(end), anchorDay=utcDay(anchor), dates=[];
  if(source.recurrence==='weekly'){
    const step=source.recurrence_interval===4?28:7;
    let day=anchorDay+Math.max(0,Math.ceil((first-anchorDay)/step))*step;
    for(;day<last;day+=step)dates.push(dayKey(day));
  }else{
    const difference=monthIndex(month)-monthIndex(anchor);
    if(difference>=0 && (source.recurrence==='monthly'||(source.recurrence==='annual'&&difference%12===0))){
      const [y,m]=parts(month), anchorDate=parts(anchor)[2];
      const lastDay=new Date(Date.UTC(y,m,0)).getUTCDate();
      dates.push(month+'-'+String(Math.min(anchorDate,lastDay)).padStart(2,'0'));
    }
  }
  return dates.filter(date=>!source.recurrence_end_date||date<=source.recurrence_end_date);
}
export function incomeOccurrence(source, scheduledDate, overrides={}) {
  const first=scheduledDate===source.expected_date;
  const offset=source.allocation_type==='month'&&source.destination_month
    ?monthIndex(source.destination_month)-monthIndex(source.expected_date):0;
  const base={
    expected_date:scheduledDate,
    expected_amount:first?source.expected_amount:(source.recurrence_amount??source.expected_amount),
    received_amount:first?source.received_amount:0,
    received_date:first?source.received_date:null,
    status:first?source.status:'expected',
    allocation_type:source.allocation_type||'unassigned',
    destination_month:source.allocation_type==='month'&&source.destination_month
      ?monthAt(monthIndex(scheduledDate)+offset)+'-01':null,
    ...(overrides[source.id+'::'+scheduledDate]||{})
  };
  return {...source,...base,id:source.id+'::'+scheduledDate,recurrenceParentId:source.id,scheduledDate};
}
export function expandIncomeForMonth(sources, overrides, month) {
  const rows=[];
  for(const source of sources){
    if(!recurring.has(source.recurrence)){rows.push(source);continue}
    if(!source.expected_date)continue;
    const dates=new Set([source.expected_date,...scheduledInMonth(source,month)]);
    if(source.allocation_type==='month'&&source.destination_month){
      const offset=monthIndex(source.destination_month)-monthIndex(source.expected_date);
      for(const date of scheduledInMonth(source,monthAt(monthIndex(month)-offset)))dates.add(date);
    }
    // Include individually moved or confirmed payments even outside their scheduled month.
    for(const key of Object.keys(overrides||{})){
      if(key.startsWith(source.id+'::'))dates.add(key.slice(source.id.length+2));
    }
    for(const date of dates)rows.push(incomeOccurrence(source,date,overrides));
  }
  return rows;
}
export function incomeOverrideFields(row) {
  return {
    expected_date:row.expected_date, expected_amount:row.expected_amount,
    received_amount:row.received_amount||0, received_date:row.received_date||null,
    status:row.status, allocation_type:row.allocation_type||'unassigned',
    destination_month:row.destination_month||null
  };
}
export function frequencyValue(source) {
  return source?.recurrence==='weekly'&&source.recurrence_interval===4?'four_weekly':source?.recurrence||'once';
}
export function frequencyFields(value) {
  return {recurrence:value==='four_weekly'?'weekly':value,recurrence_interval:value==='four_weekly'?4:1};
}
