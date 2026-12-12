/* 1.3.11: render the service price catalog from saved records without blank-table failures. */
(function(){
 'use strict';
 // Refresh the invoice selector from the same persisted catalog whenever the
 // services view is opened, including after restoring a backup.
 const populateBefore=window.populateDropdowns;
 if(populateBefore&&!populateBefore._catalog140){const wrapped=function(...args){const out=populateBefore.apply(this,args);window.refreshInvoiceItemPickers?.();return out;};wrapped._catalog140=true;window.populateDropdowns=wrapped;}
})();
