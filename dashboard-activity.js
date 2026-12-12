/* The dashboard uses the same table, paging and row actions as the source screens. */
(() => {
    'use strict';
    const panel=()=>gid('latestActivity');
    const recentKey='dashRecentOrdersTable';
    const defaultTabs=['sales','purchases','jobs','expenses','returns','clients','suppliers'];
    const idFor=key=>key==='jobs'?recentKey:'recent_'+key;
    const dateOf=row=>String(row.editedAt||row.updatedAt||row.createdAt||row.date||row.openedAt||'');
    const list=key=>appState[key]||[];
    function recentPurchases(){
        const balances=currentDocumentBalances().pur;
        return list('purchases').map(p=>{
            const balance=balances.get(p.id);
            return {...p,paid:balance?.paid??p.paid,due:balance?.remaining??p.due};
        });
    }
    const money=(id,label,get)=>TC(id,label,get,'number');
    const extras={
        returns:[
            TC('ref','رقم المرتجع',r=>r.no||r.id),TC('date','التاريخ',r=>r.date,'date'),
            TC('party','العميل / المورد',r=>r.clientName||r.supplierName),
            TC('desc','نوع المرتجع',r=>r.activityKind==='sales-return'?'مرتجع مبيعات':'مرتجع مشتريات'),
            money('total','الإجمالي',r=>r.total??r.amount),TC('notes','ملاحظات',r=>r.reason||r.notes)
        ],
        stocktake:[
            TC('date','التاريخ',r=>r.date||r.createdAt,'date'),TC('name','الصنف',r=>r.itemName||list('items').find(i=>i.id===r.itemId)?.name),
            TC('desc','البيان',r=>r.reason||r.notes),money('qty','الرصيد الفعلي',r=>r.afterQty??r.actual)
        ],
        management:[
            TC('name','المستخدم',r=>r.name||r.username),TC('role','الدور',r=>r.role==='admin'?'مدير':r.role==='cashier'?'كاشير / محاسب':'أمين مخزن'),
            TC('status','الحالة',r=>r.disabled?'موقوف':'نشط')
        ]
    };
    const sections={
        sales:{label:'المبيعات',tab:'orders',schema:'ordersTableBody',rows:()=>list('orders'),kind:'order'},
        purchases:{label:'المشتريات',tab:'purchases',schema:'purchasesTableBody',rows:recentPurchases,kind:'purchase'},
        jobs:{label:'أوامر التشغيل',tab:'orders',schema:recentKey,rows:()=>list('orders'),kind:'order'},
        expenses:{label:'المصاريف',tab:'treasury',schema:'treasuryTableBody',rows:()=>list('treasury').filter(r=>r.type==='expense'),kind:'transaction'},
        returns:{label:'المرتجعات',tab:'returns',cols:extras.returns,rows:()=>[...list('salesReturns640').map(r=>({...r,activityKind:'sales-return'})),
            ...list('corrections650').filter(r=>r.collection==='purchases'&&r.purchaseReturnQty!=null)
                .map(r=>({...r,supplierName:r.source?.supplierName,total:r.returnValue,activityKind:'purchase-return'}))],accept:()=>can('tab_returns')||can('tab_orders')||can('tab_purchases')},
        clients:{label:'العملاء',tab:'clients',schema:'clientsTableBody',rows:()=>list('clients'),kind:'client'},
        suppliers:{label:'الموردون',tab:'suppliers',schema:'suppliersTableBody',rows:()=>list('suppliers'),kind:'supplier'},
        treasury:{label:'الخزينة',tab:'treasury',schema:'treasuryTableBody',rows:()=>list('treasury'),kind:'transaction'},
        quotes:{label:'عروض الأسعار',tab:'quotes',schema:'quotesTableBody',rows:()=>list('quotes'),kind:'quote'},
        services:{label:'الخدمات',tab:'services',schema:'servicesTableBody',rows:()=>list('services'),kind:'service'},
        external:{label:'المسحوبات الخارجية',tab:'external407',schema:'servicesTableBody',rows:()=>list('services').filter(r=>r.external407),kind:'service'},
        inventory:{label:'المخزون',tab:'inventory',schema:'inventoryTableBody',rows:()=>list('items'),kind:'item'},
        stocktake:{label:'الجرد',tab:'stocktake',cols:extras.stocktake,rows:()=>list('stockAdjustments153')},
        catalog:{label:'قائمة أسعار الخدمات',tab:'services',schema:'serviceCatalogTableBody',rows:()=>list('serviceCatalog'),kind:'service-catalog'},
        operations:{label:'التشغيل والتطوير',tab:'operations',schema:'opsTable149_jobs',rows:()=>list('orders'),kind:'order'},
        cashier:{label:'الكاشير',tab:'cashier',schema:'ordersTableBody',rows:()=>list('orders').filter(r=>!r.clientId||r.source==='cashier'||r.cashier148),kind:'order'},
        management:{label:'إدارة المستخدمين',tab:'settings',cols:extras.management,rows:()=>list('users'),accept:()=>getCurrentUser()?.role==='admin'}
    };
    const jobs=TABLE_DEFS[recentKey].cols.map(col=>({...col,label:col.id==='no'?'رقم الأمر':col.id==='desc'?'نوع الشغل':col.label}));
    const filteredSections=()=>appState.isLocked?[]:Object.keys(sections).filter(id=>{
        const s=sections[id];
        return s.accept?s.accept():can('tab_'+s.tab);
    });
    for(const [id,s] of Object.entries(sections)){
        const source=TABLE_DEFS[s.schema];
        TABLE_DEFS[idFor(id)]={title:s.label,cols:id==='jobs'?jobs:s.cols||source.cols,customColumns:true,
            importKey:['sales','jobs','purchases','clients','suppliers','inventory','quotes','treasury','services','catalog'].includes(id)
                ?(id==='jobs'?'ordersTableBody':s.schema):null,sourceKey:id==='jobs'?null:s.schema};
    }
    const periods=[['latest','الأحدث'],['today','اليوم'],['week','آخر ٧ أيام'],['month','هذا الشهر'],['year','هذه السنة'],['custom','من تاريخ إلى تاريخ']];
    let active='',owner='',from='',to='',period='latest';
    function prefs(){
        const id=String(getCurrentUser()?.id||'');
        if(id!==owner){owner=id;active='';period='latest';from=to='';}
        try{return JSON.parse(localStorage.getItem('alhamd-recent:'+owner))||defaultTabs;}
        catch{return defaultTabs;}
    }
    function selected(p,allowed){
        return [...new Set((Array.isArray(p)?p:defaultTabs).filter(id=>allowed.includes(id)))];
    }
    function timeRange(){
        const today=todayStr();
        if(period==='today')return [today,today];
        if(period==='week'){
            const d=new Date(today+'T12:00:00');d.setDate(d.getDate()-6);
            return [d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),today];
        }
        if(period==='month')return [today.slice(0,7)+'-01',today];
        if(period==='year')return [today.slice(0,4)+'-01-01',today];
        return period==='custom'?[from,to]:['',''];
    }
    function rowsFor(s){
        const [low,high]=timeRange();
        return s.rows().map((row,index)=>({row,index,when:dateOf(row)}))
            .filter(({when})=>!low&&!high||when&&(!low||when.slice(0,10)>=low)&&(!high||when.slice(0,10)<=high))
            .sort((a,b)=>b.when.localeCompare(a.when)||b.index-a.index).map(entry=>entry.row);
    }
    function textCell(cell,col,row,id,clients){
        let value=col.get(row);
        const clientId = col.id==='client' ? row.clientId :
            col.id==='name' && id==='clients' ? row.id :
            col.id==='party' ? (row.clientId || (row.partyType==='client' ? row.partyId : null)) : null;
        const client=clientId!=null && clients.get(String(clientId));
        if(client){
            const button=document.createElement('button');
            button.type='button';button.className='text-teal-700 dark:text-teal-300 hover:underline';
            button.textContent=value||client.name;
            button.setAttribute('aria-label','كشف حساب '+button.textContent);
            button.onclick=event=>{event.stopPropagation();viewStatement('client',client.id);};
            cell.append(button);
        }else if(['status','stage'].includes(col.id)&&sections[id].kind==='order'){
            cell.innerHTML=getOrderStatusBadge(row.ops149?.stage||value);
            if(window.Workspace409)cell.append(Workspace409.stageButton(row,cell.firstElementChild));
        }else if(col.type==='date'){
            const date=String(value||'').replace('T',' ');
            cell.append(date.slice(0,10)||'—');
            const time=date.slice(11,16)||row.time;
            if(time){
                const small=document.createElement('small');small.style.display='block';small.textContent=time;cell.append(small);
            }
        }else if(['total','due','paid','in','out','balance','sales','price','cost','discount'].includes(col.id)&&value!=null){
            cell.textContent=id==='purchases'&&col.id==='price'?formatUnitPrice(value):formatCurrency(value);
            cell.classList.add('font-mono','font-bold');
            if(col.id==='due')cell.classList.add(value>0?'text-rose-600':'text-emerald-600');
        }else{
            if(id==='jobs'&&col.id==='no')value='#'+value;
            cell.textContent=value==null||value===''?'—':String(value);
        }
    }
    function open(s,row){
        if(appState.isLocked)return permDeny();
        if(row.activityKind==='sales-return')return window.SalesReturns640UI?.preview(row.id);
        if(row.activityKind==='purchase-return')return window.Workspace650UI?.correctionPreview(row.id);
        if(s.kind&&can('record_view'))return window.openRecordDetails(s.kind,row.id);
        switchTab(s.tab);
    }
    function actionsFor(s,row){
        switch(s.kind){
            case 'client':case 'supplier':
                return can(s.kind==='client'?'cli_statement':'sup_statement')?
                    [['كشف الحساب','fa-file-invoice',()=>viewStatement(s.kind,row.id)]]:[];
            case 'purchase':return can('pur_edit')?[['تعديل الوارد','fa-pen',()=>openEditPurchase(row.id)]]:[];
            case 'service':return can('svc_edit')?[['تعديل الخدمة','fa-pen',()=>openEditService(row.id)]]:[];
            case 'quote':return can('quote_create')?[['تعديل العرض','fa-pen',()=>editQuote(row.id)]]:[];
            case 'transaction':return can('tre_edit')?[['تعديل الحركة','fa-pen',()=>openEditTransaction(row.id)]]:[];
            case 'item':return can('stock_edit')?[['تعديل الصنف','fa-pen',()=>openEditItem(row.id)]]:[];
            default:return [];
        }
    }
    function render(){
        const host=panel();if(!host)return;
        const preferences=prefs(),allowed=filteredSections(),chosen=selected(preferences,allowed);
        if(!chosen.length&&allowed.length)chosen.push(allowed[0]);
        if(!chosen.includes(active))active=chosen[0]||'';
        const tabs=host.querySelector('[data-activity-tabs]');
        tabs.replaceChildren(...chosen.map(id=>{
            const b=document.createElement('button');b.type='button';b.textContent=sections[id].label;
            b.setAttribute('aria-pressed',String(id===active));b.onclick=()=>{active=id;render();};return b;
        }));
        const table=host.querySelector('table'),body=table.tBodies[0],shell=table.parentElement;
        const s=sections[active],key=idFor(active),area=host.querySelector('[data-activity-tools]');
        if(body.id!==key){
            for(const el of Array.from(area.children))el.remove();
            for(const id of [body.id+'Pager','totalControl_'+body.id])gid(id)?.remove();
            body.id=key;table.id=key+'Table';
        }
        shell.hidden=!s;host.querySelector('[data-activity-controls]').hidden=!s;
        const showAll=host.querySelector('[data-activity-all]');
        showAll.hidden=!s;
        showAll.onclick=()=>{
            if(active==='returns'){
                switchTab('orders');
                gid('returnHistory640')?.scrollIntoView({block:'start'});
            }else if(s)switchTab(s.tab);
        };
        if(!s)return;
        host.querySelector('[data-activity-period]').value=period;
        const custom=host.querySelector('[data-activity-custom]');custom.hidden=period!=='custom';
        custom.querySelector('[name=from]').value=from;custom.querySelector('[name=to]').value=to;
        const cols=tableCols(key),head=table.tHead.rows[0];
        head.replaceChildren(...[...cols,{id:'actions',label:'إجراءات'}].map(col=>{
            const th=document.createElement('th');th.className='py-2.5 px-3';th.scope='col';th.textContent=col.label;th.dataset.columnLabel=col.label;return th;
        }));
        body.replaceChildren();
        const rows=pageRows(key,rowsFor(s),render,area);
        const clients=new Map(can('cli_statement')?list('clients').map(c=>[String(c.id),c]):[]);
        for(const row of rows){
            const tr=body.insertRow();tr.className='hover:bg-slate-50 transition border-b border-slate-100';
            if(s.kind){tr.dataset.recordType=s.kind;tr.dataset.recordId=String(row.id);}
            if(row.activityKind)tr.onclick=event=>{if(!event.target.closest('button,a,input,select'))open(s,row);};
            for(const col of cols){const td=tr.insertCell();td.className='py-2.5 px-3';textCell(td,col,row,active,clients);}
            const cell=tr.insertCell();cell.className='py-2.5 px-3 text-center whitespace-nowrap';
            if(s.kind==='order')cell.innerHTML=renderOrderActionButtons32(row);
            else Workspace405.recordActions(cell,()=>open(s,row),actionsFor(s,row));
        }
        if(!rows.length){const cell=body.insertRow().insertCell();cell.colSpan=cols.length+1;cell.textContent='لا توجد عمليات مطابقة.';cell.className='p-6 text-center text-slate-500';}
        shell.before(host.querySelector('[data-activity-controls]'));
        autoTotals(table);
        const totalBar=gid('totalControl_'+key),pageBar=gid(key+'Pager');
        if(totalBar&&pageBar)totalBar.after(pageBar);
        applyTableView(table);
        window.Alhamd148UI?.refreshTableWidths?.();
        window.updateHeaderSortIndicators163?.();
    }
    function customize(){
        const allowed=filteredSections(),visible=selected(prefs(),allowed);
        gid('activityCustomize')?.remove();
        const modal=document.createElement('dialog');modal.id='activityCustomize';modal.className='ws405-delete-review bg-white';
        const title=document.createElement('h2');title.textContent='تخصيص أحدث العمليات';modal.append(title);
        const options=document.createElement('div');options.className='recent-options';
        const sequence=[...new Set([...visible,...allowed])];
        for(const id of sequence){
            const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=id;
            input.checked=visible.includes(id);label.append(input,sections[id].label);
            const cell=document.createElement('div');cell.append(label);
            for(const [symbol,move] of [['↑',-1],['↓',1]]){
                const b=document.createElement('button');b.type='button';b.textContent=symbol;b.setAttribute('aria-label',symbol+' '+sections[id].label);
                b.onclick=()=>{const other=move<0?cell.previousElementSibling:cell.nextElementSibling;if(other)move<0?other.before(cell):other.after(cell);};
                cell.append(b);
            }
            options.append(cell);
        }
        modal.append(options);
        const save=document.createElement('button');save.type='button';save.textContent='حفظ';save.className='ws405-button';
        save.onclick=()=>{
            const keys=Array.from(options.querySelectorAll('input:checked'),input=>input.value);
            if(!keys.length)return showToast('اختر قسمًا واحدًا على الأقل','warning');
            localStorage.setItem('alhamd-recent:'+owner,JSON.stringify(keys));modal.close();render();
        };
        const cancel=document.createElement('button');cancel.type='button';cancel.className='ws405-button';cancel.textContent='إلغاء';cancel.onclick=()=>modal.close();
        modal.append(save,cancel);document.body.append(modal);modal.addEventListener('close',()=>modal.remove(),{once:true});modal.showModal();
    }
    function install(){
        const host=panel();
        const sel=host.querySelector('[data-activity-period]');
        for(const [key,label] of periods)sel.add(new Option(label,key));
        sel.onchange=()=>{period=sel.value;refreshTableView(idFor(active));};
        host.querySelector('[data-activity-custom]').onsubmit=event=>{
            event.preventDefault();const form=event.currentTarget;
            const a=form.elements.from.value,b=form.elements.to.value;
            if(a&&b&&a>b)return showToast('تاريخ البداية بعد تاريخ النهاية','warning');
            from=a;to=b;refreshTableView(idFor(active));
        };
        host.querySelector('[data-activity-customize]').onclick=customize;
        render();
    }
    window.DashboardActivity={render,isTable:key=>key===recentKey||key.startsWith('recent_')};
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();
