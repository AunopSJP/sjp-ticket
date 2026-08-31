import { AfterViewChecked, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TicketChatInboxItem, TicketChatService } from '../../core/services/ticket-chat.service';
import { TicketMessage } from '../../core/models/notification.model';
import { Icon } from '../../shared/icon/icon';
@Component({selector:'app-admin-messages',standalone:true,imports:[CommonModule,FormsModule,Icon],templateUrl:'./admin-messages.html',styleUrl:'./admin-messages.css'})
export class AdminMessagesComponent implements OnInit, OnDestroy, AfterViewChecked {
 private chat=inject(TicketChatService); private router=inject(Router); items=signal<TicketChatInboxItem[]>([]); selected=signal<TicketChatInboxItem|null>(null); messages=signal<TicketMessage[]>([]); loading=signal(true); loadingChat=signal(false); sending=signal(false); draft=''; selectedDepartmentId=signal<number|null>(null); activeTab=signal<'active'|'closed'>('active'); private poll:ReturnType<typeof setInterval>|null=null; private shouldScroll=false;
 mobileChatOpen=signal(false);
 departments(){const map=new Map<number,string>();for(const item of this.items())map.set(item.department_id,item.department_name);return [...map].map(([id,name])=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name,'th'))}
 filteredItems(){const id=this.selectedDepartmentId();return this.items().filter(item=>(this.activeTab()==='closed'?item.status==='closed':item.status!=='closed')).filter(item=>id===null||item.department_id===id)}
 changeTab(tab:'active'|'closed'){this.activeTab.set(tab);const next=this.filteredItems()[0];if(next)this.select(next);else{this.selected.set(null);this.messages.set([])}}
 changeDepartment(event:Event){const value=(event.target as HTMLSelectElement).value;this.selectedDepartmentId.set(value?Number(value):null);const next=this.filteredItems()[0];if(next)this.select(next);else{this.selected.set(null);this.messages.set([])}}
 ngOnInit(){this.reload()} ngOnDestroy(){if(this.poll)clearInterval(this.poll)}
 reload(){this.loading.set(true);this.chat.inbox().subscribe({next:r=>{this.items.set(r.items);const old=this.selected();const visible=this.filteredItems();const next=old&&visible.find(i=>i.ticket_id===old.ticket_id)||visible[0];if(next)this.select(next);else{this.selected.set(null);this.messages.set([])}this.loading.set(false)},error:()=>this.loading.set(false)})}
 select(item:TicketChatInboxItem){this.selected.set(item);this.loadHistory(item.ticket_id);if(this.poll)clearInterval(this.poll);this.poll=setInterval(()=>this.loadHistory(item.ticket_id,true),3000)}
 loadHistory(id:string,silent=false){if(!silent)this.loadingChat.set(true);this.chat.getHistoryForAdmin(id).subscribe({next:r=>{this.messages.set(r.items);this.shouldScroll=true;this.loadingChat.set(false);this.chat.markReadByAdmin(id).subscribe({error:()=>{}})},error:()=>this.loadingChat.set(false)})}
 send(){const item=this.selected(), text=this.draft.trim();if(!item||!text)return;this.sending.set(true);this.chat.sendFromAdmin(item.ticket_id,text).subscribe({next:m=>{this.messages.update(list=>[...list,m]);this.shouldScroll=true;this.draft='';this.sending.set(false);this.reload();setTimeout(()=>{const el=document.querySelector('.messages-page .conversation-messages') as HTMLElement|null;if(el)el.scrollTop=el.scrollHeight},300)},error:()=>this.sending.set(false)})}
 ngAfterViewChecked(){if(!this.shouldScroll)return;this.shouldScroll=false;const scrollToLatest=()=>{const el=document.querySelector('.messages-page .conversation-messages') as HTMLElement|null;if(el){el.scrollTop=el.scrollHeight;el.scrollTo({top:el.scrollHeight,left:0,behavior:'auto'})}};queueMicrotask(scrollToLatest);requestAnimationFrame(scrollToLatest);setTimeout(scrollToLatest,80);setTimeout(scrollToLatest,240)}
 open(item:TicketChatInboxItem){this.select(item);this.mobileChatOpen.set(true)} closeMobileChat(){this.mobileChatOpen.set(false)} openTicket(item:TicketChatInboxItem){this.router.navigate(['/admin/tickets',item.ticket_id])}
}
