// Fotopunkte und Radien für die Probefahrten des Vereins.
const ExplorerChallenge = (() => {
    const checkpoints = [
        {id:"sternbruecke", name:"Sternbrücke", category:"Magdeburg · Brückenbau", lat:52.11629, lon:11.63188, radius:100, points:10, description:"Fotografiere den Brückenbogen vom Westufer am Hammersteinweg. Halte abseits des Radwegs an."},
        {id:"wartberg", name:"Bismarckturm Wartberg", category:"Hohe Börde · Aussicht", lat:52.15128, lon:11.48471, points:20, description:"Fotografiere den Turm von außen und nimm ein Stück Bördelandschaft mit ins Bild. Du musst nicht auf den Turm."},
        {id:"trogbruecke", name:"Wasserstraßenkreuz · Trogbrücke", category:"Hohenwarthe · Wasserbau", lat:52.23056, lon:11.70421, radius:120, points:20, description:"Zeige die Trogbrücke vom Elberadweg am Ostufer nahe dem Radlerparkplatz. Vielleicht passt auch der große Bilderrahmen ins Motiv."},
        {id:"pretzien", name:"Pretziener Wehr", category:"Pretzien · Wasserbau", lat:52.03919, lon:11.82811, radius:85, points:20, description:"Suche vom öffentlichen Uferweg aus eine Perspektive, in der man die Konstruktion des Wehrs erkennt."},
        {id:"poemmelte", name:"Ringheiligtum Pömmelte", category:"Pömmelte · Archäologie", lat:51.99711, lon:11.79969, radius:110, points:25, description:"Halte vom Besucherweg aus einen Ausschnitt der hölzernen Pfostenringe fest."},
        {id:"kalimandscharo", name:"Kalimandscharo", category:"Zielitz · Aussicht", lat:52.31294, lon:11.68636, radius:500, points:25, description:"Fotografiere die Kalihalde von einem öffentlich zugänglichen, sicheren Haltepunkt in der Nähe des Infopoints. Bleib außerhalb des Werksgeländes und beachte die Beschilderung. Ein Aufstieg ist nicht nötig."},
        {id:"hundisburg", name:"Schloss Hundisburg", category:"Hundisburg · Schloss", lat:52.24933, lon:11.40025, radius:120, points:25, description:"Fotografiere das Schloss von der öffentlichen Zufahrt aus. Suche dir einen Blick, der einen Turm oder die Fassade gut zeigt."},
        {id:"egeln", name:"Wasserburg Egeln", category:"Egeln · Burg", lat:51.94397, lon:11.43761, radius:100, points:25, description:"Finde außen an der Anlage ein Motiv mit Burgmauer, Tor oder Wassergraben. Ein Museumsbesuch ist nicht nötig."},
        {id:"salzblume", name:"Salzblume", category:"Schönebeck · Kunst", lat:52.02314, lon:11.74042, radius:60, points:15, description:"Fotografiere die stählernen Segel von der Elbuferpromenade aus. Wenn du magst, nimm die Elbe mit ins Bild."},
        {id:"leitzkau", name:"Schloss Leitzkau", category:"Leitzkau · Schloss", lat:52.06239, lon:11.94936, radius:110, points:25, description:"Halte die Schlossanlage vom öffentlichen Zugang aus fest. Ein Foto der Fassade, des Tors oder der ehemaligen Stiftskirche genügt."}
    ].map(cp => ({radius:50,...cp}));
    const retiredNames = {
        dom: "Magdeburger Dom",
        rotehorn: "Stadtpark Rotehorn",
        hafen: "Treffpunkt Wissenschaftshafen",
        stern: "Spur am Stern"
    };
    function distance(lat, lon, cp) {
        const rad = n => n * Math.PI / 180;
        const a = Math.sin(rad(cp.lat-lat)/2)**2 + Math.cos(rad(lat))*Math.cos(rad(cp.lat))*Math.sin(rad(cp.lon-lon)/2)**2;
        return 12742000 * Math.asin(Math.sqrt(Math.min(1,a)));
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
    return {checkpoints,retiredNames,distance,thumbnail};
})();
