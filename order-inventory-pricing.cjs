'use strict';

const {isDeepStrictEqual}=require('node:util');
const cents = amount => Math.round(Number(amount || 0) * 100);

function stockPricing(state) {
  const items = new Set((state.items || []).map(item => item.id));
  const result = new Map();
  for (const rule of state.pricing149 || []) {
    if (rule.enabled === false || !rule.ref?.startsWith('stock:')) continue;
    const id = rule.ref.slice(6);
    if (!items.has(id) || result.has(id)) continue;
    const tiers = (rule.tiers || []).map(tier => ({
      min:Math.ceil(tier.min),max:tier.max == null ? null : Math.floor(tier.max),unit:cents(tier.price)
    })).filter(tier => tier.max === null || tier.max >= tier.min);
    if (tiers.length) result.set(id, {
      tiers,extraColor:cents(rule.extraColor),back:cents(rule.back),setup:cents(rule.setup),minimum:cents(rule.minimum)
    });
  }
  return result;
}

function resolveInventoryPricing(categories, state) {
  if (!Array.isArray(categories)) return categories;
  const prices = stockPricing(state);
  return categories.map(({pricing,...category}) => ({...category,
    ...(category.stockId&&prices.has(category.stockId)?{pricing:prices.get(category.stockId)}:{}),
    ...(Array.isArray(category.sections)?{sections:category.sections.map(({pricing,...section}) => ({...section,
      ...(prices.has(section.stockId) ? {pricing:prices.get(section.stockId)} : {})
    }))}:{})
  }));
}

function syncCatalogPricing(repo,state){
  const current=repo.catalog(),categories=resolveInventoryPricing(current.categories,state);
  if(isDeepStrictEqual(categories,current.categories))return false;
  repo.set({...current,categories});return true;
}
module.exports = {stockPricing,resolveInventoryPricing,syncCatalogPricing};
