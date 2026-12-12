'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('portal',{request:async(name,data)=>{const r=await ipcRenderer.invoke('customer-orders',name,data);if(!r.ok)throw Error(r.error);return r.value;}});
