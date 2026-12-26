export const social={guestWait:8000,length:100,count:3,window:5000,host:30000,invite:60000,history:40,name:24,password:32,poll:15000,retry:5000}
export function accept(times:number[],now:number){
 while(times.length&&now-times[0]>=social.window)times.shift()
 if(times.length>=social.count)return false
 times.push(now);return true
}
