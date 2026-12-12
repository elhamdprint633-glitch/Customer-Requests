'use strict';
const MARKER = '$native650$';
const clone = (v) => JSON.parse(JSON.stringify(v));
const can = require('./permissions-650.js').can;
function users650(users) {
  return (users || []).map((u) => ({ ...u, pin: MARKER }));
}
function public650(s) {
  if (!s) return null;
  const shop = s.shopSettings || {};
  return {
    _public650: true,
    isLocked: true,
    currentUser: s.currentUser,
    users: (s.users || []).map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      role: u.role,
      pin: MARKER,
      pinLength: u.pinLength || 4,
      pinDefault: !!u.pinDefault
    })),
    shopSettings: Object.fromEntries(
      ['name', 'subTitle', 'logo', 'ui']
        .filter((k) => shop[k] !== undefined)
        .map((k) => [k, clone(shop[k])])
    ),
    orders: [],
    items: [],
    clients: [],
    suppliers: [],
    purchases: [],
    treasury: [],
    services: [],
    quotes: [],
    adjustments: []
  };
}
const collections={
  treasury:['tab_treasury'],clients:['tab_clients','tab_orders','tab_cashier'],
  suppliers:['tab_suppliers','tab_purchases'],orders:['tab_orders','tab_operations'],
  purchases:['tab_purchases'],services:['tab_services'],quotes:['tab_quotes'],
  adjustments:['cli_statement','sup_statement'],salesReturns640:['tab_orders'],
  corrections650:['finance_reverse'],costs149:['ops_cost','profit_view'],
  waste149:['ops_waste','profit_view'],externalAllocations650:['ops_cost','profit_view'],
  shifts149:['ops_shift'],stockAdjustments153:['tab_stocktake']
};
const costFields={
  items:['buyPrice','avgCost166','openingUnitCost','cost'],
  serviceCatalog:['cost','unitCost'],orders:['costSnapshot149','profit','grossProfit']
};
function hiddenCollection(user,name) {
  return collections[name] && !collections[name].some(permission=>can(user,permission));
}
function redactForRole(state,user) {
  if(user.role==='admin')return;
  for(const name of Object.keys(collections))if(hiddenCollection(user,name))delete state[name];
  if(!can(user,'stock_cost'))for(const [name,fields] of Object.entries(costFields)){
    for(const row of state[name]||[])for(const field of fields)delete row[field];
  }
  if(!can(user,'tab_treasury'))for(const name of ['cashierShifts','internalWallets147','wallets147','walletTransactions147','paymentRequests147'])delete state[name];
}
function restoreHidden(prior,next,user) {
  if(!user||user.role==='admin')return next;
  const allowed=clone(prior);
  redactForRole(allowed,user);
  for(const name of Object.keys(prior)) {
    if(!Object.hasOwn(allowed,name)){
      const submitted=next[name];
      if(Array.isArray(submitted)&&submitted.length){
        const derivedPayment=name==='treasury'&&submitted.every(row=>
          (row.kind==='deposit'&&can(user,'inv_create')&&next.orders?.some(o=>o.id===row.orderId))||
          (row.kind==='purchase_payment'&&can(user,'pur_add')&&next.purchases?.some(p=>p.id===row.purchaseId)));
        if(!derivedPayment)throw Error('لا توجد صلاحية لتعديل هذا القسم');
        const known=new Set(prior[name].map(row=>row.id));
        if(submitted.some(row=>known.has(row.id)))throw Error('لا توجد صلاحية لتعديل سند غير ظاهر للحساب');
        next[name]=[...clone(prior[name]),...submitted];
      }else next[name]=clone(prior[name]);
    }
  }
  if(!can(user,'stock_cost'))for(const [name,fields] of Object.entries(costFields)){
    const originals=new Map((prior[name]||[]).map(row=>[String(row.id),row]));
    for(const row of next[name]||[]){
      const original=originals.get(String(row.id));
      if(!original)continue;
      for(const field of fields){
        if(original[field]===undefined) delete row[field];
        else row[field]=clone(original[field]);
      }
    }
  }
  return next;
}
function project(s, authenticated, user) {
  if (!s) return null;
  const value = typeof s === 'string' ? JSON.parse(s) : s;
  if (!authenticated) return JSON.stringify(public650(value));
  const out = clone(value);
  out.users = users650(out.users);
  delete out._public650;
  delete out.auditTrail166;
  if(user)redactForRole(out,user);
  return JSON.stringify(out);
}
function mergePins(prior, next) {
  const old = new Map((prior.users || []).map((u) => [String(u.id), u]));
  for (const u of next.users || [])
    if (u.pin === MARKER || u.pin === undefined) {
      const p = old.get(String(u.id));
      if (!p) throw Error('اختر PIN صالحًا للحساب الجديد');
      u.pin = p.pin;
    }
  return next;
}
module.exports = { MARKER, project, mergePins, public650, restoreHidden, redactForRole };
