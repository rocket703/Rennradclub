// Beispielparcours. Partner- und Geheimstationen sind keine offiziellen Standorte.
const ExplorerChallenge = (() => {
    const checkpoints = [
        {id:"dom", name:"Magdeburger Dom", category:"Sehenswürdigkeit", lat:52.1257, lon:11.6340, points:20, description:"Vom Domplatz aus hast du die Türme im Blick. Steig ab und suche dir dein eigenes Motiv."},
        {id:"rotehorn", name:"Stadtpark Rotehorn", category:"Natur", lat:52.1198, lon:11.6495, radius:90, points:30, description:"Radle ins Grüne: Dein Fotopunkt liegt im Stadtpark nahe dem Adolf-Mittag-See."},
        {id:"hafen", name:"Treffpunkt Wissenschaftshafen", category:"Partnerstandort · Beispiel", lat:52.1482, lon:11.6581, radius:80, points:25, description:"Eine mögliche Partnerstation am alten Hafen. Hier treffen Industriegeschichte und Elbufer aufeinander."},
        {id:"stern", name:"Spur am Stern", category:"Geheimer Checkpoint", lat:52.1116, lon:11.6295, points:35, description:"Suche im Umfeld des Klosterbergegartens nach einem Detail, das dir beim Vorbeifahren nie aufgefallen wäre."}
    ].map(cp => ({radius:50,...cp}));
    function distance(lat, lon, cp) {
        const rad = n => n * Math.PI / 180;
        const a = Math.sin(rad(cp.lat-lat)/2)**2 + Math.cos(rad(lat))*Math.cos(rad(cp.lat))*Math.sin(rad(cp.lon-lon)/2)**2;
        return 12742000 * Math.asin(Math.sqrt(Math.min(1,a)));
    }
    let connection;
    function database() {
        if (!connection) connection = new Promise((resolve,reject) => {
            const req = indexedDB.open("rcm-explorer-2027",1);
            req.onupgradeneeded = () => req.result.createObjectStore("visits",{keyPath:"id"});
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        return connection;
    }
    async function visits(entry) {
        const db = await database();
        return new Promise((resolve,reject) => {
            const tx = db.transaction("visits",entry ? "readwrite" : "readonly");
            const store = tx.objectStore("visits");
            const req = entry ? store.add(entry) : store.getAll();
            tx.oncomplete = () => resolve(req.result);
            tx.onabort = () => reject(tx.error);
        });
    }
    async function thumbnail(file) {
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            const scale = Math.min(1,640/Math.max(img.width,img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1,Math.round(img.width*scale));
            canvas.height = Math.max(1,Math.round(img.height*scale));
            canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
            return canvas.toDataURL("image/jpeg",0.78);
        } finally { URL.revokeObjectURL(url); }
    }
    return {checkpoints,distance,visits,thumbnail};
})();
