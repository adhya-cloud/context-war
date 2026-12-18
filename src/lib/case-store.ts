/** Browser-local case database. The legacy localStorage history remains readable. */
const DB="context-war-workspace";
function openDatabase():Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB,2);
    request.onupgradeneeded=()=>{
      const db=request.result;
      if (!db.objectStoreNames.contains("cases")) db.createObjectStore("cases",{keyPath:"key"});
      if (!db.objectStoreNames.contains("reviews")) db.createObjectStore("reviews",{keyPath:"id"}).createIndex("caseId","caseId");
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error("Browser database is busy."));
  });
}
export interface ReviewEvent { id:string; caseId:string; claimIndex:number; sourceId:string; field:string; reviewedAt:string }
export async function storeReview(event:ReviewEvent):Promise<void> {
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("reviews","readwrite");
    tx.objectStore("reviews").put(event);
    tx.oncomplete=()=>{db.close();resolve();};
    tx.onerror=()=>{db.close();reject(tx.error);};
    tx.onabort=()=>{db.close();reject(tx.error);};
  });
}
export async function loadReviews(caseId:string):Promise<ReviewEvent[]> {
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("reviews","readonly");
    const req=tx.objectStore("reviews").index("caseId").getAll(caseId);
    req.onsuccess=()=>resolve(req.result as ReviewEvent[]);
    req.onerror=()=>reject(req.error);
    tx.oncomplete=()=>db.close();
    tx.onerror=()=>{db.close();reject(tx.error);};
  });
}
export async function loadCases<T>():Promise<T[]> {
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction("cases","readonly");
    const request=transaction.objectStore("cases").getAll();
    request.onsuccess=()=>resolve(request.result as T[]);
    request.onerror=()=>reject(request.error);
    transaction.oncomplete=()=>db.close();
    transaction.onerror=()=>{db.close();reject(transaction.error);};
  });
}
export async function storeCase<T extends {key:string}>(entry:T):Promise<void> {
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction("cases","readwrite");
    transaction.objectStore("cases").put(entry);
    transaction.oncomplete=()=>{db.close();resolve();};
    transaction.onerror=()=>{db.close();reject(transaction.error);};
    transaction.onabort=()=>{db.close();reject(transaction.error);};
  });
}
