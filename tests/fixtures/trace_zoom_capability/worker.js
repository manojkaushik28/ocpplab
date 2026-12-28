// Generated only into an owned fresh profile's unpacked extension directory.
// No content script, storage, fetch, remote code or broad tab enumeration.
const OWN_URL="__OWN_URL__";
let ownedTabId=null;
async function exactTab(){
 if(!Number.isInteger(ownedTabId))throw Error('OWNED_TAB_REQUIRED');
 const tab=await chrome.tabs.get(ownedTabId);
 if(tab.id!==ownedTabId||tab.url!==OWN_URL||tab.pendingUrl&&tab.pendingUrl!==OWN_URL)throw Error('EXACT_LOOPBACK_TAB_REQUIRED');
 return tab;
}
globalThis.ownedZoomProbe=Object.freeze({
 ownURL:OWN_URL,
 async create(){if(ownedTabId!==null)throw Error('OWNED_TAB_ALREADY_CREATED');const tab=await chrome.tabs.create({url:OWN_URL,active:true});if(!Number.isInteger(tab.id))throw Error('OWNED_TAB_REQUIRED');ownedTabId=tab.id;return{tabId:ownedTabId,ownURL:OWN_URL};},
 async set(factor){if(factor!==1&&factor!==2)throw Error('EXACT_ZOOM_FACTOR_REQUIRED');await exactTab();await chrome.tabs.setZoomSettings(ownedTabId,{mode:'automatic',scope:'per-tab'});await exactTab();await chrome.tabs.setZoom(ownedTabId,factor);await exactTab();return{tabId:ownedTabId,factor:await chrome.tabs.getZoom(ownedTabId),settings:await chrome.tabs.getZoomSettings(ownedTabId),ownURL:OWN_URL};},
 async read(){await exactTab();return{tabId:ownedTabId,factor:await chrome.tabs.getZoom(ownedTabId),settings:await chrome.tabs.getZoomSettings(ownedTabId),ownURL:OWN_URL};}
});
chrome.runtime.onInstalled.addListener(()=>{globalThis.ownedZoomInstalled=true;});
