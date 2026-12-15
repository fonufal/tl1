// No student positions are persisted. Browser GPS is a fallible client claim.
function evaluateAttendance(input,window,location,now){
 if(!window||window.cancelled!==false||!Number.isFinite(now)||!Number.isFinite(Date.parse(window.opensAt))||!Number.isFinite(Date.parse(window.closesAt))||Date.parse(window.opensAt)>=Date.parse(window.closesAt))return 'closed';
 if(now<Date.parse(window.opensAt)||now>=Date.parse(window.closesAt))return 'closed';
 const valid=p=>p&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180&&Number.isFinite(p.accuracy)&&p.accuracy>=0;
 if(!valid(input)||!valid(location)||!Number.isFinite(location.radius)||location.radius<=0||location.radius>500)return 'uncertain';
 const rad=x=>x*Math.PI/180,dp=rad(location.latitude-input.latitude),dl=rad(location.longitude-input.longitude),h=Math.sin(dp/2)**2+Math.cos(rad(input.latitude))*Math.cos(rad(location.latitude))*Math.sin(dl/2)**2;
 const d=6371008.8*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h)))),a=input.accuracy+location.accuracy;
 // Conservative: both the reference location and the student's measurement have error.
 return d+a<=location.radius?'compatible':d-a>location.radius?'outside':'uncertain';
}
function attendanceDate(now){return new Date(now-3*3600000).toISOString().slice(0,10)}
