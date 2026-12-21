// Fotopunkte und Radien für die Probefahrten des Vereins.
const ExplorerChallenge = (() => {
    const checkpoints = [
        {id:"sternbruecke", name:"Sternbrücke", category:"Magdeburg · Brückenbau", lat:52.11629, lon:11.63188, radius:100, description:"Fotografiere den Brückenbogen vom Westufer am Hammersteinweg. Halte abseits des Radwegs an."},
        {id:"wartberg", name:"Bismarckturm Wartberg", category:"Hohe Börde · Aussicht", lat:52.15128, lon:11.48471, description:"Fotografiere den Turm von außen und nimm ein Stück Bördelandschaft mit ins Bild. Du musst nicht auf den Turm."},
        {id:"trogbruecke", name:"Wasserstraßenkreuz · Trogbrücke", category:"Hohenwarthe · Wasserbau", lat:52.23056, lon:11.70421, radius:120, description:"Zeige die Trogbrücke vom Elberadweg am Ostufer nahe dem Radlerparkplatz. Vielleicht passt auch der große Bilderrahmen ins Motiv."},
        {id:"pretzien", name:"Pretziener Wehr", category:"Pretzien · Wasserbau", lat:52.03919, lon:11.82811, radius:85, description:"Suche vom öffentlichen Uferweg aus eine Perspektive, in der man die Konstruktion des Wehrs erkennt."},
        {id:"poemmelte", name:"Ringheiligtum Pömmelte", category:"Pömmelte · Archäologie", lat:51.99711, lon:11.79969, radius:110, description:"Halte vom Besucherweg aus einen Ausschnitt der hölzernen Pfostenringe fest."},
        {id:"kalimandscharo", name:"Kalimandscharo", category:"Zielitz · Aussicht", lat:52.31294, lon:11.68636, radius:500, description:"Fotografiere die Kalihalde von einem öffentlich zugänglichen, sicheren Haltepunkt in der Nähe des Infopoints. Bleib außerhalb des Werksgeländes und beachte die Beschilderung. Ein Aufstieg ist nicht nötig."},
        {id:"hundisburg", name:"Schloss Hundisburg", category:"Hundisburg · Schloss", lat:52.24933, lon:11.40025, radius:120, description:"Fotografiere das Schloss von der öffentlichen Zufahrt aus. Suche dir einen Blick, der einen Turm oder die Fassade gut zeigt."},
        {id:"egeln", name:"Wasserburg Egeln", category:"Egeln · Burg", lat:51.94397, lon:11.43761, radius:100, description:"Finde außen an der Anlage ein Motiv mit Burgmauer, Tor oder Wassergraben. Ein Museumsbesuch ist nicht nötig."},
        {id:"salzblume", name:"Salzblume", category:"Schönebeck · Kunst", lat:52.02314, lon:11.74042, radius:60, description:"Fotografiere die stählernen Segel von der Elbuferpromenade aus. Wenn du magst, nimm die Elbe mit ins Bild."},
        {id:"leitzkau", name:"Schloss Leitzkau", category:"Leitzkau · Schloss", lat:52.06239, lon:11.94936, radius:110, description:"Halte die Schlossanlage vom öffentlichen Zugang aus fest. Ein Foto der Fassade, des Tors oder der ehemaligen Stiftskirche genügt."},
        {id:"domplatz", name:"Domplatz", category:"Magdeburg · Stadtgeschichte", lat:52.126, lon:11.634, radius:85, description:"Fotografiere die Domtürme vom Domplatz. Such dir einen Bildausschnitt, der Platz und Kirche verbindet."},
        {id:"hubbruecke", name:"Hubbrücke", category:"Magdeburg · Brückenbau", lat:52.12028, lon:11.63639, radius:140, description:"Fotografiere die Hubportale von einer frei zugänglichen Uferseite. Du musst nicht auf die Brücke."},
        {id:"rothensee", name:"Schiffshebewerk Rothensee", category:"Magdeburg · Wasserbau", lat:52.22472, lon:11.67181, radius:120, description:"Fotografiere den Trog oder einen der Türme vom öffentlichen Weg am Hebewerk."},
        {id:"windmuehle", name:"Bockwindmühle Hohenwarthe", category:"Hohenwarthe · Mühle", lat:52.21847, lon:11.71367, radius:90, description:"Nimm die Flügel der Mühle und ein Stück vom Weinberg ins Bild. Bleib auf dem öffentlichen Weg."},
        {id:"wolmirstedt", name:"Schlossdomäne Wolmirstedt", category:"Wolmirstedt · Burg", lat:52.24628, lon:11.62681, radius:100, description:"Fotografiere vom öffentlichen Zugang aus einen Teil der Schlossdomäne, etwa die Mauern der Kapelle."},
        {id:"veltheimsburg", name:"Veltheimsburg", category:"Bebertal · Burg", lat:52.23944, lon:11.33056, radius:140, description:"Suche auf dem öffentlichen Weg eine Perspektive, aus der Burg oder Turm zu sehen sind."},
        {id:"ummendorf", name:"Burg Ummendorf", category:"Ummendorf · Burg", lat:52.15514, lon:11.18267, radius:100, description:"Setz den Bergfried oder das Burgtor von der Straße aus ins Bild."},
        {id:"altenhausen", name:"Schloss Altenhausen", category:"Altenhausen · Schloss", lat:52.26278, lon:11.254, radius:125, description:"Fotografiere Schloss oder Turm von der öffentlichen Zufahrt aus. Du musst nicht in den Hof."},
        {id:"wanzleben", name:"Burg Wanzleben", category:"Wanzleben · Burg", lat:52.06481, lon:11.4435, radius:110, description:"Finde am öffentlichen Zugang einen Blick auf das Burgtor oder den Bergfried."},
        {id:"oschersleben", name:"Burg Oschersleben", category:"Oschersleben · Burg", lat:52.02425, lon:11.22503, radius:100, description:"Fotografiere die Außenmauer oder den Eingang der Burg vom öffentlichen Straßenraum aus."},
        {id:"hoetensleben", name:"Grenzdenkmal Hötensleben", category:"Hötensleben · Zeitgeschichte", lat:52.12267, lon:11.01325, radius:130, description:"Halte von einem Besucherweg aus ein sichtbares Detail der erhaltenen Grenzanlagen fest."},
        {id:"gardelegen", name:"Rathaus Gardelegen", category:"Gardelegen · Altstadt", lat:52.52639, lon:11.3925, radius:90, description:"Fotografiere den Rathausturm vom Marktplatz und nimm den Stadtplatz mit ins Bild."},
        {id:"bismarckturm-burg", name:"Bismarckturm Burg", category:"Burg · Aussicht", lat:52.27564, lon:11.87261, radius:80, description:"Fotografiere den Aussichtsturm am Flämingberg vom Weg aus. Eine Besteigung ist nicht nötig."},
        {id:"jerichow", name:"Kloster Jerichow", category:"Jerichow · Backsteinromanik", lat:52.50228, lon:12.01583, radius:140, description:"Fotografiere die beiden Türme vom öffentlichen Bereich vor der Klosteranlage."},
        {id:"zerbst", name:"Schlossruine Zerbst", category:"Zerbst · Schloss", lat:51.96389, lon:12.08181, radius:125, description:"Fotografiere vom öffentlichen Zugang aus ein Detail der erhaltenen Schlossfassade."},
        {id:"barby", name:"Elbbrücke Barby", category:"Barby · Brückenbau", lat:51.97861, lon:11.88444, radius:200, description:"Fotografiere die ehemalige Eisenbahnbrücke vom erlaubten Uferweg oder vom öffentlichen Steg, falls er geöffnet ist."},
        {id:"gradierwerk", name:"Gradierwerk Bad Salzelmen", category:"Schönebeck · Salzgeschichte", lat:51.99903, lon:11.72339, radius:110, description:"Halte die Reisigwand oder den Uhrturm vom öffentlichen Weg im Kurpark aus fest."},
        {id:"bernburg", name:"Schloss Bernburg", category:"Bernburg · Schloss", lat:51.79389, lon:11.73444, radius:140, description:"Fotografiere den Eulenspiegelturm oder eine Fassade vom öffentlichen Zugang am Schlossberg."},
        {id:"ploetzkau", name:"Schloss Plötzkau", category:"Plötzkau · Schloss", lat:51.74414, lon:11.68856, radius:125, description:"Such dir auf dem öffentlichen Zugang einen Blick auf den Schlossbau oder den Turm."},
        {id:"koethen", name:"Schloss Köthen", category:"Köthen · Schloss", lat:51.75361, lon:11.97667, radius:130, description:"Fotografiere von außen den Schlosszugang oder einen markanten Teil der Fassade."}
    ];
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
    const start = checkpoints[0];
    const scoredCheckpoints = checkpoints.map(cp => ({
        radius: 50,
        ...cp,
        points: 50 + Math.min(25, Math.floor(distance(start.lat, start.lon, cp) / 1000))
    }));
    return {checkpoints: scoredCheckpoints,retiredNames,distance,thumbnail};
})();
