# Caricamento di una scena

Il percorso nuovo convive con `ManifestLoader`. I manifest piatti restano sul vecchio caricatore. Un documento `openlime-asset` o `openlime-scene` non passa da `mergeManifests`.

## Due documenti

`openlime-asset` è il pacchetto congelato: grafo di nodi, sorgenti, preset e profili di lente. La radice è sempre un gruppo, non ha `toParent` e dichiara `spatial.space.id`.

`openlime-scene` è il mondo della camera: una lista piatta di istanze, ciascuna con il proprio placement. Lo stesso asset può comparire più volte. Lo spazio della scena coincide con quello della camera: origine al centro, x a destra, y in alto. Il CRS è solo un'etichetta: la versione 1 non riproietta, e un CRS diverso da quello del genitore è un errore di caricamento (`CRS_INCOMPATIBLE`). Una trasformazione `affine2d` è rifiutata (`TRANSFORM_AFFINE_UNSUPPORTED`).

`SceneSession.openLegacy` importa un manifest piatto in un asset sintetico. Eventi, plugin e connessioni vengono scartati. Il passaggio è a senso unico.

`open` non scarica `instance.url`: l'host passa i documenti già letti. Un URI relativo resta com'è finché l'host non fornisce `resolveUrl`. `sources.*.layout.type` (`image`, `deepzoom`, `deepzoom1px`) viene inoltrato al layer. Il caricatore non legge il `.dzi`: tile size e overlap arrivano da quel file.

## Stato e grafo

Il grafo vivo è l'interfaccia. Un gruppo non si disegna: il suo toggle nasconde o mostra il sottoalbero e lascia intatti i flag dei discendenti. La visibilità effettiva è `effective(child) = effective(parent) && enabled(child)`; in un gruppo esclusivo il figlio è attivo solo se è la selezione. Se `required` è omesso, il gruppo è obbligatorio e una selezione mancante viene riparata sul primo figlio.

Lo stato è separato dai documenti. Ogni comando clona lo stato e lo ripristina se lancia. Un comando riuscito pubblica una volta sola.

L'ordine dei punti è: trasformazione locale del nodo, poi gli antenati, poi il placement dell'istanza. `compose` applica prima questa similarità e poi l'argomento.

## Classi

### `SceneSession`

Apre i documenti e possiede grafo e stato.

- `SceneSession.open(scene, { assets })` apre una scena. Gli asset mancanti si passano in `assets`, indicizzati per id. Un `document` inline sull'istanza ha la precedenza e deve avere lo stesso id.
- `SceneSession.openAsset(asset)` monta un solo asset con placement identità.
- `SceneSession.openLegacy(manifest)` importa un manifest piatto.

Gli id qualificati sono `''` per la scena, l'id dell'istanza, e `instanceId/nodeId` per un nodo. `getNode`, `getParent`, `getChildren`, `getAncestors` e `getDescendants` leggono il grafo. `effectiveEnabled` è la visibilità effettiva. `assetTransform` resta dentro l'asset; `worldTransform` aggiunge il placement. `activeLeaves` elenca le foglie visibili, dal fondo verso il primo piano.

I comandi sono `setInstanceEnabled`, `setNodeEnabled`, `selectGroupChild`, `setLayerRendering`, `setLayerControl`, `setLensEnabled`, `selectLensChoice`, `setLensControl` e `setAssetTransform`. `exportState` e `importState` spostano uno snapshot. `addListener` restituisce la funzione di disiscrizione e viene chiamato dopo un comando riuscito.

### `SceneProjection`

Proietta la sessione su un target con `layers`, di solito `viewer.canvas`. A ogni pubblicazione chiama `reconcile` e chiede un solo ridisegno.

`Canvas.layers` contiene le foglie, anche quelle nascoste (`visible: false`). Due istanze con la stessa sorgente condividono la cache ma sono due `Layer` distinti. I gruppi non diventano layer.

Il profilo di una lente può nominare `controller`. I valori ammessi sono `openlime:controller-lens` e `openlime:controller-focus-context`. Se il campo manca si usa il primo. La proiezione non importa i controller: passa l'id a `createController`, e a `releaseController` quando la lente viene smontata.

Le lenti stanno sopra tutte le foglie. Il centro e il raggio restano in spazio scena; `LayerLens` li porta in viewport al momento del disegno. `coordinateSpace` della lente deve essere `"asset"`. Un primo piano `subtree` diventa un unico figlio `stack`: le sue foglie stanno su `lens.layers` e non sono chiavi di `Canvas.layers`. Mentre la lente è attiva, la scelta di sfondo sostituisce lo slot dell'host senza cambiare il rendering memorizzato. I controlli di slot valgono solo per quello slot.

Il costruttore richiede `createLayer`. `createLens`, `createController`, `releaseController`, `resolveUrl` e `getLocalBounds` sono opzionali. `layer(qualifiedId)` restituisce il layer della foglia. `fitPolicy` (`active`, `all`, `declared`) calcola i bounds; con `viewer.autofit: false` la proiezione non sposta la camera.

### `createOpenLIMELayer`, `createOpenLIMELens` e `createOpenLIMEController`

`createOpenLIMELayer` è la fabbrica per il viewer WebGL. Copia la similarità su un `Transform` e costruisce il `Layer` del tipo indicato dal descrittore (`image`, `rti`, `sc`, `neural`, `brdf`, `hdr`, `multispectral`, `maskedimage`). I campi di `buildLayerFields` (`url`, `layout`, `normals`, …) passano così come sono. Il caricamento dei byte resta nel `Layer`. Senza `sourceLayer` è il layer primario e sostituisce `derive()`, così un secondo contesto tiene le tile e riceve uno shader nuovo. `createOpenLIMELens` costruisce il `LayerLens` e richiede la camera. `createOpenLIMEController` costruisce `ControllerLens` o `ControllerFocusContext` dall'id del profilo. Chi chiama la proiezione lo registra sul pointer manager.

`SceneProjection` non importa queste funzioni: i test passano fabbriche finte e restano senza i moduli WebGL. Nel viewer si passano le tre funzioni esportate dal bundle.

### `SceneTree`

Disegna il grafo in un contenitore e traduce i controlli in comandi della sessione. Si ridisegna a ogni pubblicazione. Non crea layer.

### `Similarity`

`Similarity` è la stessa matematica di `Transform` (`P' = z * R(a) * P + T`) e non importa `Transform.js`. La proiezione la copia su un `Transform` solo in `createOpenLIMELayer`.

### Gli adapter

Un adapter descrive un tipo di renderer. Non importa `Layer`, `Shader` o `Transform`: dice alla proiezione quali opzioni, shader e sorgenti sono ammessi, e quali campi passare al costruttore del layer. Non c'è una classe base. Ogni tipo è un oggetto in un file proprio; `adapters.js` li registra e tiene le funzioni comuni.

| File | Tipo | Layer | Sorgente |
| --- | --- | --- | --- |
| `AdapterImage.js` | `openlime:image` | `image` | un URI, shader `standard`, nessun modo |
| `AdapterRTI.js` | `openlime:rti` | `rti` | un URI (`info.json`), opzione `normals`, modi luce / normali / diffuse / gray_diffuse / specular |
| `AdapterSC.js` | `openlime:sc` | `sc` | lo stesso pacchetto a URI singolo dell'RTI; i modi sono quelli di `ShaderSC`; `normals` non è esposto |
| `AdapterNeural.js` | `openlime:neural` | `neural` | un URI, shader `neural` o `standard`, opzioni `convergenceSpeed`, `maxTiles`, `adaptiveRelight` |
| `AdapterBRDF.js` | `openlime:brdf` | `brdf` | `sources` con ruoli: `kd` e `normals` obbligatori, `ks` e `gloss` opzionali; un solo `layout` |
| `AdapterHDR.js` | `openlime:hdr` | `hdr` | un URI; modi `reinhard`, `aces`, `exposure`, `balanced`; `loader: "radiance"` per un file `.hdr` |
| `AdapterMultispectral.js` | `openlime:multispectral` | `multispectral` | un `info.json`; `presets` è l'id di un'altra sorgente; `ctw` è il nome di un preset in quel file (senza, RGB è nero); modi `rgb` e `single_band` |
| `AdapterMaskedImage.js` | `openlime:maskedimage` | `maskedimage` | un URI di immagine scalare; `format` opzionale (`vec4` se omesso); shader `scalarimage`, nessun modo |

Immagine, RTI, SC, neural, HDR, multispettrale e masked image usano `sourceBinding: 'single'`: il renderer indica `source`, un id in `asset.sources`. BRDF usa `sourceBinding: 'channels'`: `renderer.sources` mappa il ruolo sull'id della sorgente. I canali diventano stringhe URL, più il `layout` comune. Se i layout non coincidono il caricamento fallisce con `CHANNEL_LAYOUT`. Combiner e annotazioni non sono sorgenti di dataset.

Campi del descrittore:

- `type`, `layerType`, `sourceBinding`, `knownOptions`, `defaultShader`, `shaders`, `modes`, `parameters`, `controls`.
- `sourceFingerprint(ctx)` entra nella chiave di condivisione. RTI ci mette `normals`, perché cambia i raster. HDR ci mette `format` e `loader`. Il multispettrale ci mette `colorEncoding`. Masked image ci mette `format`. Gli altri restituiscono `{}`.
- `buildLayerFields(ctx)` restituisce i campi extra del costruttore (`url`, `layout`, e le opzioni che il layer legge). Per un URI singolo parte da `singleCtxFields`. BRDF restituisce `channels` (ruolo → URL) e un `layout`.
- `validateOptions(options, path, diagnostics)` è facoltativo. Immagine e SC non lo dichiarano. RTI, neural, BRDF, HDR, multispettrale e masked image controllano il tipo delle proprie opzioni.
- `validateChannels(channels, path, diagnostics)` è facoltativo. BRDF lo usa per esigere lo stesso layout su ogni canale.
- `validateDocument(renderer, sources, path, diagnostics)` è facoltativo e gira all'apertura. Il multispettrale lo usa per esigere che `presets` indichi una sorgente con `uri`.

Funzioni comuni, in `adapters.js`:

- `adapterFor(type)` trova il descrittore, oppure `null`.
- `validateRendererOptions` rifiuta le chiavi assenti da `knownOptions` (`RENDERER_OPTION`) e, se esiste, chiama `validateOptions`.
- `validatePreset` rifiuta uno shader, un modo, un parametro o un controllo che il descrittore non offre (`PRESET_SHADER`, `PRESET_MODE`, `PRESET_PARAMETER`, `PRESET_CONTROL`). I preset visibili restano solo quelli scritti nel documento.
- `resolveRendererSources` lega il renderer alle sorgenti dell'asset. Per `single` serve `renderer.source` con `uri`. Per `channels` servono i ruoli in `channelRoles.required`; quelli opzionali si saltano se mancano. Se il descrittore ha `validateChannels`, viene chiamato lì.
- `buildSourceKey` è la chiave di cache: tipo, URI risolto, revisione, layout e fingerprint. Due istanze con la stessa chiave condividono il record e restano due `Layer`.
- `buildSourceRecord` è lo stesso contenuto, tenuto per diagnostica.

`adapterFields.js` esporta `layoutOf` (il `layout.type` della sorgente, oppure `image`) e `singleCtxFields` (`url` risolto e `layout`). Sta fuori dal registro così i descrittori non importano `adapters.js`.

Un tipo nuovo è un file `Adapter*.js` più una riga nell'elenco di `adapters.js`. `createOpenLIMELayer` va esteso solo se il `layerType` non è già registrato su `Layer`.

## Uso minimo

```javascript
const session = OpenLIME.SceneSession.open(scene, { assets: { [asset.id]: asset } });
const viewer = new OpenLIME.Viewer('.openlime', { background: '#222' });
new OpenLIME.SceneProjection(session, viewer.canvas, {
	createLayer: OpenLIME.createOpenLIMELayer,
	createLens: OpenLIME.createOpenLIMELens,
	createController(spec) {
		const controller = OpenLIME.createOpenLIMEController(spec);
		viewer.pointerManager.onEvent(controller);
		return controller;
	},
	releaseController: controller => viewer.pointerManager.offEvent(controller)
});
new OpenLIME.SceneTree(session, document.querySelector('.tree'));
```

L'esempio con due copie dello stesso asset, lenti e cassetto del grafo è `dist/examples/scene-viewer/`. La galleria con un dataset per adapter è `dist/examples/scene-adapters/`. I test sono `npm run test:scene`.
