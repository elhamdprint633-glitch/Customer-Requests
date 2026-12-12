'use strict';

const fields = {
  size: {label:'المقاس', type:'choice'},
  quantity: {label:'الكمية', type:'quantity'},
  color: {label:'لون المنتج', type:'choice'},
  sides: {label:'أوجه الطباعة', type:'choice'},
  inks: {label:'عدد ألوان الطباعة', type:'inks'},
  inkNames: {label:'لون الطباعة', type:'inksText'}
};
const integer = (v,min,max) => Number.isSafeInteger(v) && v>=min && v<=max;
const catalogLimit = 1750000;
function bad(message) { throw Object.assign(Error(message), {status:400}); }
function text(value,max) {
  if(typeof value!=='string'||!value.trim()||value.length>max||/[\x00-\x1f]/.test(value)) bad('راجع أسماء الخدمات والقيم والأسعار.');
  return value.trim();
}
function key(value) {
  if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(value)) bad('معرّف خدمة أو حقل غير صالح.');
  return value;
}
function unique(values) { return [...new Set(values)]; }
function picture(value = '') {
  if (typeof value !== 'string' || value.length > 65500 ||
      (value && !/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))) bad('صورة التصنيف أو المقاس غير صالحة.');
  return value;
}

function sectionPricing(pricing) {
  if (!Array.isArray(pricing.tiers) || !pricing.tiers.length || pricing.tiers.length > 160) bad('راجع شرائح تسعير الصنف.');
  const tiers = pricing.tiers.map(({min,max,unit}) => {
    if (!integer(min,1,1000000) || (max !== null && !integer(max,min,1000000)) || !integer(unit,0,10000000)) bad('راجع شريحة كمية أو سعر صنف المخزن.');
    return {min,max,unit};
  }).sort((a,b) => a.min-b.min);
  if (tiers.some((t,i) => i && (tiers[i-1].max === null || tiers[i-1].max >= t.min))) bad('شرائح تسعير الصنف متداخلة.');
  const {extraColor=0,back=0,setup=0,minimum=0} = pricing;
  if (![extraColor,back,setup,minimum].every(value => integer(value,0,100000000))) bad('راجع إضافات قاعدة تسعير الصنف.');
  return {tiers,extraColor,back,setup,minimum};
}

function faceCount(value, options) {
  const normalized = String(value).replace(/[٠-٩۰-۹]/g, n => String(n.charCodeAt(0) - (n <= '٩' ? 1632 : 1776)));
  const number = /\d+/.exec(normalized)?.[0];
  if (number) return Number(number);
  if (/واحد|فردي/.test(normalized)) return 1;
  if (/وجهين|وجهان|مزدوج/.test(normalized)) return 2;
  return options.indexOf(value)+1;
}

function categoryList(input) {
  if(!Array.isArray(input)||input.length>300) bad('راجع عدد الخدمات.');
  const used = new Set();
  const result = input.map(c=>{
    if(!c||typeof c!=='object'||Array.isArray(c)) bad('بطاقة غير صالحة.');
    const kind=c.kind==='group'?'group':'service', parentId=c.parentId?key(c.parentId):'';
    const quantityMode=c.quantityMode==='options'?'options':'legacy';
    const id=key(c.id), name=text(c.name,80);
    if(used.has(id)) bad('خدمة مكررة.');
    used.add(id);
    if(!Array.isArray(c.fields)||c.fields.length>24||!Array.isArray(c.rates)||c.rates.length>6500) bad('راجع عدد الحقول وشرائح الأسعار.');
    const fieldIds=new Set();
    const definition=c.fields.map(f=>{
      const id=key(f.id);
      if(['constructor','prototype','__proto__'].includes(id)||fieldIds.has(id)) bad('حقل مكرر داخل الخدمة.');
      fieldIds.add(id);
      const type=Object.hasOwn(fields,id)?fields[id].type:'choice', label=text(f.label,70);
      if(!Array.isArray(f.options)||f.options.length>160) bad('راجع القيم المتاحة.');
      const options=unique(f.options.map(v=>text(String(v),80)));
      if(type==='quantity'&&options.some(v=>!/^\d+$/.test(v)||!integer(Number(v),1,1000000))) bad('الكميات يجب أن تكون أعدادًا صحيحة موجبة.');
      if(type==='inks'&&options.some(v=>!/^\d+$/.test(v)||!integer(Number(v),1,12))) bad('اختر عدد ألوان من 1 إلى 12.');
      const normalized=type==='quantity'||type==='inks'?unique(options.map(v=>String(Number(v)))):options;
      if(f.visible!==false&&type!=='inksText'&&!normalized.length&&c.enabled!==false) bad('أضف خيارات لكل حقل ظاهر أو أخفِ الحقل.');
      if(type==='quantity'&&!normalized.length&&c.enabled!==false) bad('أضف كمية واحدة على الأقل للخدمة.');
      const additions = [];
      const incremental = id === 'sides' && f.incremental === true;
      if (id === 'sides' || id === 'inks') {
        const counts = incremental ? normalized.map(value => faceCount(value,normalized)) : normalized.map(Number);
        if (incremental && counts.some(n => !integer(n,1,12))) bad('اختر عدد أوجه من 1 إلى 12.');
        const allowed = id === 'sides' && !incremental ? normalized : Array.from(
          {length: Math.max(0, ...counts)}, (_, index) => String(index + 1)
        ).slice(1);
        if (f.additions != null && !Array.isArray(f.additions)) bad('راجع إضافات تكلفة الطباعة.');
        const seen = new Set();
        for (const addition of f.additions || []) {
          if (!allowed.includes(addition.value) || seen.has(addition.value) || !integer(addition.cents, 0, 10000000))
            bad('راجع سعر الوجه أو اللون الإضافي.');
          seen.add(addition.value);
          additions.push({value: addition.value, cents: addition.cents});
        }
      }
      return {id,label,type,options:normalized,visible:f.visible!==false,...(incremental?{incremental}:{}),...(additions.length ? {additions} : {})};
    });
    if(kind!=='group'&&!fieldIds.has('quantity')) bad('حقل الكمية مطلوب لتسعير الطلب.');
    const rates=c.rates.map(rate=>{
      if(!integer(rate.min,1,1000000)||!integer(rate.unit,1,10000000)) bad('راجع بداية شريحة السعر وسعر القطعة.');
      const selectors={};
      for(const [field,value] of Object.entries(rate.selectors||{})){
        const f=definition.find(x=>x.id===field);
        if(!f||!f.visible||!['choice','inks'].includes(f.type)||!f.options.includes(value)) bad('شرط السعر لازم يطابق اختيارًا في حقل ظاهر.');
        selectors[field]=value;
      }
      const stockId=rate.stockId ? text(rate.stockId,128) : '';
      const flat=rate.flat??0;
      if(!integer(flat,0,100000000)) bad('راجع سعر الشريحة.');
      return {min:rate.min,unit:rate.unit,selectors,stockId,flat};
    });
    const signatures=rates.map(r=>JSON.stringify([r.min,Object.entries(r.selectors).sort()]));
    if(unique(signatures).length!==rates.length) bad('شريحتان بنفس الكمية والشروط.');
    const overlap=(a,b)=>Object.entries(a.selectors).every(([id,v])=>b.selectors[id]==null||b.selectors[id]===v);
    const groups=new Map();
    for(const r of rates){
      const k=r.min+'-'+Object.keys(r.selectors).length;
      const group=groups.get(k)||[];
      for(const other of group){
        if(overlap(r,other))
          bad('فيه شرائح بنفس الأولوية بتطابق نفس الاختيارات. خصّص الشروط أو غيّر بداية الكمية.');
      }
      group.push(r);groups.set(k,group);
    }
    const size = definition.find(f => f.id==='size' && f.visible);
    if (!Array.isArray(c.sections ?? []) || (c.sections?.length || 0)>160) bad('راجع قائمة المقاسات أو الأقسام.');
    const sectionValues = new Set();
    const sections = (c.sections||[]).map(s => {
      if (!size?.options.includes(s.value) || sectionValues.has(s.value)) bad('المقاس المرتبط لازم يكون ضمن اختيارات التصنيف.');
      sectionValues.add(s.value);
      const stockId = s.stockId ? text(s.stockId,128) : '';
      return {value:s.value,image:picture(s.image),stockId,...(stockId&&s.pricing ? {pricing:sectionPricing(s.pricing)} : {})};
    });
    const image=picture(c.image);
    const stockId=c.stockId?text(c.stockId,128):'';
    return {id,name,enabled:c.enabled!==false,fields:definition,rates,...(parentId?{parentId}:{}),...(c.kind?{kind}:{}),
      ...(quantityMode==='options'?{quantityMode}:{}),...(stockId?{stockId,...(c.pricing?{pricing:sectionPricing(c.pricing)}:{})}:{}),
      ...(image?{image}:{}),...(sections.length?{sections}:{})};
  });
  const byId=new Map(result.map(c=>[c.id,c]));
  for(const node of result){
    const seen=new Set([node.id]);let at=node;
    while(at.parentId){
      const parent=byId.get(at.parentId);
      if(!parent)bad('البطاقة الأب غير موجودة.');
      if(parent.kind!=='group')bad('البطاقة الأب يجب أن تكون تصنيفًا يحتوي بطاقات فرعية.');
      if(seen.has(parent.id))bad('لا يمكن وضع بطاقة داخل نفسها أو داخل أحد فروعها.');
      if(seen.size>=12)bad('الحد الأقصى لتداخل البطاقات 12 مستوى.');
      seen.add(parent.id);at=parent;
    }
  }
  return result;
}
function categoryPath(categories,node){
 const path=[],seen=new Set(),byId=new Map(categories.map(c=>[c.id,c]));
 while(node){if(seen.has(node.id))return [];seen.add(node.id);path.unshift(node);node=node.parentId?byId.get(node.parentId):null;}
 return path;
}
function categoryAvailable(categories,node){
 if(!node)return false;const chain=categoryPath(categories,node);
 return chain.length>0&&chain.every(c=>c.enabled!==false)&&(!chain[0].parentId);
}
function publicCategories(categories){
 const available=categories.filter(c=>categoryAvailable(categories,c));
 const visible=new Set();
 for(const c of available)if(c.kind!=='group')for(const parent of categoryPath(available,c))visible.add(parent.id);
 return available.filter(c=>visible.has(c.id)).map(publicCategory);
}

function rating(category, selection, quantity) {
  return category.rates.filter(r=>r.min<=quantity&&Object.entries(r.selectors).every(([k,v])=>selection[k]===v))
    .sort((a,b)=>Object.keys(b.selectors).length-Object.keys(a.selectors).length || b.min-a.min)[0];
}

function imagePath(category, section) {
  return '/api/catalog-image?category='+encodeURIComponent(category)+(section==null?'':'&section='+encodeURIComponent(section));
}

function catalogImage(config, query) {
  if (!config.enabled) return null;
  const category = config.categories.find(c => c.id === query.get('category'));
  if (!categoryAvailable(config.categories,category)) return null;
  const section = query.get('section');
  const image = section===null ? category.image : category.sections?.find(s => s.value===section)?.image;
  if (!image) return null;
  const [,type,base64] = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(image) || [];
  return type ? {type,base64} : null;
}

function publicCategory(category) {
  if(category.kind==='group')return {id:category.id,name:category.name,kind:'group',...(category.parentId?{parentId:category.parentId}:{}),...(category.image?{image:imagePath(category.id)}:{})};
  const size = category.fields.find(f => f.id==='size' && f.visible);
  const sections = size?.options.map(value => {
    const section = category.sections?.find(s => s.value===value);
    return {value,...(section?.image ? {image:imagePath(category.id,value)} : {}),
      ...(section?.pricing && category.quantityMode!=='options' ? {quantityEntry:'number'} : {})};
  });
  return {
    id:category.id,name:category.name,...(category.parentId?{parentId:category.parentId}:{}),
    ...(category.kind?{kind:category.kind}:{}),...(category.quantityMode==='options'?{quantityMode:'options'}:{}),
    ...(category.pricing&&category.quantityMode!=='options'?{quantityEntry:'number'}:{}),
    ...(category.image ? {image:imagePath(category.id)} : {}),
    ...(sections?.length ? {sections} : {}),
    fields:category.fields.filter(f=>f.visible).map(({id,label,type,options})=>({id,label,type,options})),
    defaultQuantity:Number(category.fields.find(f=>f.id==='quantity').options[0])
  };
}

function delivery(value) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||'')) bad('اختر تاريخ الاستلام.');
  const d=new Date(value+'T12:00:00Z');
  if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==value) bad('تاريخ الاستلام غير صحيح.');
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(value<today) bad('اختر تاريخ استلام من اليوم أو بعده.');
  return {date:value,day:new Intl.DateTimeFormat('ar-EG',{weekday:'long',timeZone:'Africa/Cairo'}).format(d)};
}

function readSelection(cfg, input, quoteOnly=false) {
  const category=cfg.categories?.find(c=>c.id===input.category&&c.enabled);
  if(!categoryAvailable(cfg.categories,category)||category.kind==='group') bad('الخدمة غير متاحة. حدّث الصفحة.');
  const selection={}, notes=[];
  const qtyField=category.fields.find(f=>f.id==='quantity');
  const qty=qtyField.visible ? Number(input.qty) : Number(qtyField.options[0]);
  for(const f of category.fields){
    if(!f.visible||!['choice','inks'].includes(f.type)) continue;
    const value=input.selection?.[f.id];
    if(!f.options.includes(value)) bad('اختر '+f.label+' من القائمة.');
    selection[f.id]=value;
    notes.push({label:f.label,value});
  }
  const section = category.sections?.find(s => s.value===selection.size);
  const linkedPricing = section?.pricing||category.pricing;
  if (!integer(qty,1,1000000) || ((!linkedPricing || category.quantityMode==='options') && !qtyField.options.includes(String(qty))))
    bad(linkedPricing&&category.quantityMode!=='options' ? 'أدخل كمية صحيحة من 1 إلى 1000000.' : 'اختر كمية من القائمة.');
  const inkField=category.fields.find(f=>f.id==='inkNames'&&f.visible);
  let inkNames=[];
  if(inkField&&!quoteOnly){
    const n=Number(selection.inks||1);
    if(!Array.isArray(input.inkNames)||input.inkNames.length!==n) bad('أدخل لون كل طباعة.');
    inkNames=input.inkNames.map(v=>text(v,80));
    inkNames.forEach((v,i)=>notes.push({label:inkField.label+' '+(i+1),value:v}));
  }
  const rate=linkedPricing ? linkedPricing.tiers.find(t => qty>=t.min && (t.max===null||qty<=t.max)) : rating(category,selection,qty);
  const sideOptions=category.fields.find(f=>f.id==='sides'&&f.visible);
  const inkOptions=category.fields.find(f=>f.id==='inks'&&f.visible);
  const face = sideOptions ? faceCount(selection.sides,sideOptions.options) : 1;
  const extra = (options,count,fallback=0) => {
    const additions = new Map((options?.additions||[]).map(a => [Number(a.value),a.cents]));
    let total=0;
    for (let step=2;step<=count;step++) total+=additions.get(step)??fallback;
    return total;
  };
  const sides=face<=1 ? 0 : sideOptions.incremental ? extra(sideOptions,face,linkedPricing?.back||0)
    : sideOptions.additions?.find(a=>a.value===selection.sides)?.cents??((linkedPricing?.back||0)*(face-1));
  const inks=extra(inkOptions,Number(selection.inks||1),linkedPricing?.extraColor||0);
  const unit=rate?rate.unit+sides+inks:0;
  const setup=linkedPricing?.setup??rate?.flat??0;
  const quote=rate?{unit,setup,total:Math.max(unit*qty+setup,linkedPricing?.minimum||0)}:null;
  const categoryName=categoryPath(cfg.categories,category).map(c=>c.name).join(' / ');
  return {category:category.id,categoryName,qty,selection,inkNames,details:notes,quote,stockId:section?.stockId||category.stockId||rate?.stockId||'',spec:[categoryName,...notes.map(n=>n.label+': '+n.value)].join('، ')};
}

function migrateLegacy(variants) {
  if(!variants.length) return [];
  const values=fn=>unique(variants.map(fn));
  const quantities=unique([50,100,500,...variants.flatMap(v=>v.tiers.map(t=>t.min))]).sort((a,b)=>a-b).slice(0,100);
  const visible=(id,label,options)=>({id,label,type:fields[id]?.type||'choice',options:options.map(String),visible:true});
  const traditional=v=>v.sides===1?'وجه واحد':'وجهين';
  return [{
    id:'legacy-bags',name:'طباعة شنط',enabled:true,
    fields:[
      visible('size','المقاس',values(v=>v.size)),visible('quantity','الكمية',quantities),
      visible('material','الخامة',values(v=>v.material)),visible('sides','أوجه الطباعة',values(traditional)),
      visible('inks','عدد ألوان الطباعة',values(v=>String(v.colors))),visible('inkNames','لون الطباعة',[])
    ],
    rates:variants.flatMap(v=>v.tiers.map(t=>({min:t.min,unit:t.unit,flat:v.setup,stockId:'',selectors:{size:v.size,material:v.material,sides:traditional(v),inks:String(v.colors)}})))
  }];
}
function cartLines(cfg, lines, quoteOnly=false) {
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 20) bad('أضف من بند واحد إلى 20 بندًا للطلب.');
  return lines.map(line => {
    if (!line || typeof line !== 'object' || Array.isArray(line)) bad('بند غير صالح.');
    return readSelection(cfg, line, quoteOnly);
  });
}
function cartTotal(lines) {
  return lines.every(line=>line.quote)
    ? {total: lines.reduce((sum,line)=>sum+line.quote.total,0)}
    : null;
}
module.exports={cartLines,cartTotal,migrateLegacy,fields,categoryList,categoryPath,categoryAvailable,publicCategories,publicCategory,readSelection,rating,delivery,catalogImage,catalogLimit};
