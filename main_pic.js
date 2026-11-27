/** 読み込まれた画像一覧（{ id, order, file, img, url } の配列） */
let images = [];
/** 現在表示中の画像インデックス */
let currentIndex = -1;

/* ==================== IndexedDB 永続化 ==================== */

const DB_NAME = "ff14StickyImageDB";
const DB_VERSION = 2;
const STORE_NAME = "images";
const SNAPSHOT_STORE = "snapshots";
let dbPromise = null;

/** IndexedDBを開く（初回のみ作成・以降はキャッシュしたPromiseを返す） */
function openDB(){
    if( dbPromise ) return dbPromise;
    dbPromise = new Promise( ( resolve, reject ) => {
        const req = indexedDB.open( DB_NAME, DB_VERSION );
        req.onupgradeneeded = ( ev ) => {
            const db = ev.target.result;
            if( !db.objectStoreNames.contains( STORE_NAME ) ){
                const store = db.createObjectStore( STORE_NAME, {keyPath: "id", autoIncrement: true} );
                store.createIndex( "order", "order", {unique: false} );
            }
            if( !db.objectStoreNames.contains( SNAPSHOT_STORE ) ){
                db.createObjectStore( SNAPSHOT_STORE, {keyPath: "name"} );
            }
        };
        req.onsuccess = () => {
            req.result.onversionchange = () => {
                req.result.close();
                dbPromise = null;
            };
            resolve( req.result );
        };
        req.onerror = () => reject( req.error );
        req.onblocked = () => alert( "保存データを更新できません。他のタブで開いている画像版を閉じてください。" );
    } );
    return dbPromise;
}

function snapshotError( error ){
    console.error( "画像セットの保存データを操作できませんでした", error );
    alert( "画像セットの保存データを操作できませんでした。ブラウザの保存設定や保存容量を確認してください。" );
}

async function getSnapshots(){
    const db = await openDB();
    return new Promise( ( resolve, reject ) => {
        const tx = db.transaction( SNAPSHOT_STORE, "readonly" );
        const req = tx.objectStore( SNAPSHOT_STORE ).getAll();
        req.onsuccess = () => resolve( req.result );
        req.onerror = () => reject( req.error );
    } );
}

function updateSnapshots( snapshots, selectedName = "" ){
    const select = document.querySelector( "#saved-images" );
    select.replaceChildren( new Option( "選択してください", "" ) );
    for( const snapshot of snapshots ){
        select.add( new Option( snapshot.name, snapshot.name ) );
    }
    select.value = selectedName;
}

async function saveSnapshot(){
    const name = document.querySelector( "#save-name" ).value.trim();
    if( !name ){
        alert( "保存名を入力してください。" );
        return;
    }
    if( images.length === 0 || currentIndex < 0 ){
        alert( "保存する画像を選択してください。" );
        return;
    }
    try{
        const snapshots = await getSnapshots();
        if( snapshots.some( ( snapshot ) => snapshot.name === name ) &&
            !confirm( `「${name}」を上書きしますか？` ) ){
            return;
        }
        const snapshot = {
            name,
            images: images.map( ( entry ) => ({
                name: entry.file.name,
                type: entry.file.type,
                blob: entry.blob
            }) ),
            currentIndex,
            scaleMode: document.querySelector( "#scale-mode" ).value,
            maxWidth: document.querySelector( "#max-width" ).value,
            maxHeight: document.querySelector( "#max-height" ).value
        };
        const db = await openDB();
        await new Promise( ( resolve, reject ) => {
            const tx = db.transaction( SNAPSHOT_STORE, "readwrite" );
            tx.objectStore( SNAPSHOT_STORE ).put( snapshot );
            tx.oncomplete = resolve;
            tx.onabort = () => reject( tx.error );
        } );
        document.querySelector( "#save-name" ).value = name;
        updateSnapshots( await getSnapshots(), name );
    }catch( error ){
        snapshotError( error );
    }
}

async function loadSnapshot(){
    const name = document.querySelector( "#saved-images" ).value;
    if( !name ){
        alert( "読み込む画像セットを選択してください。" );
        return;
    }
    if( images.length > 0 && !confirm( "現在の画像一覧を置き換えます。よろしいですか？" ) ){
        return;
    }
    let entries = [];
    try{
        const snapshots = await getSnapshots();
        const snapshot = snapshots.find( ( item ) => item.name === name );
        if( !snapshot ){
            alert( "選択した画像セットが見つかりません。ページを再読み込みしてください。" );
            return;
        }
        if( !Array.isArray( snapshot.images ) || snapshot.images.length === 0 ||
            !snapshot.images.every( ( item ) => item && typeof item.name === "string" &&
                typeof item.type === "string" && item.blob instanceof Blob ) ||
            !Number.isInteger( snapshot.currentIndex ) || snapshot.currentIndex < 0 ||
            snapshot.currentIndex >= snapshot.images.length ||
            !["fit", "fill", "stretch", "original"].includes( snapshot.scaleMode ) ||
            typeof snapshot.maxWidth !== "string" || typeof snapshot.maxHeight !== "string" ){
            throw new Error( "保存データの形式が正しくありません。" );
        }
        for( const [order, item] of snapshot.images.entries() ){
            const url = URL.createObjectURL( item.blob );
            const entry = {id: null, order, file: {name: item.name, type: item.type}, blob: item.blob, img: new Image(), url};
            entries.push( entry );
            await new Promise( ( resolve, reject ) => {
                entry.img.onload = resolve;
                entry.img.onerror = () => reject( new Error( `画像を読み込めません: ${item.name}` ) );
                entry.img.src = url;
            } );
        }
        const db = await openDB();
        await new Promise( ( resolve, reject ) => {
            const tx = db.transaction( STORE_NAME, "readwrite" );
            const store = tx.objectStore( STORE_NAME );
            store.clear();
            for( const entry of entries ){
                const req = store.add( {order: entry.order, name: entry.file.name, type: entry.file.type, blob: entry.blob} );
                req.onsuccess = () => { entry.id = req.result; };
            }
            tx.oncomplete = resolve;
            tx.onabort = () => reject( tx.error );
        } );
        images.forEach( ( entry ) => URL.revokeObjectURL( entry.url ) );
        images = entries;
        entries = [];
        document.querySelector( "#scale-mode" ).value = snapshot.scaleMode;
        document.querySelector( "#max-width" ).value = snapshot.maxWidth;
        document.querySelector( "#max-height" ).value = snapshot.maxHeight;
        document.querySelector( "#save-name" ).value = name;
        showImage( snapshot.currentIndex );
    }catch( error ){
        entries.forEach( ( entry ) => URL.revokeObjectURL( entry.url ) );
        snapshotError( error );
    }
}

/**
 * 画像レコードをDBに追加する
 * @param {{order:number, name:string, type:string, blob:Blob}} record
 * @returns {Promise<number>} 追加されたレコードのid
 */
async function dbAdd( record ){
    const db = await openDB();
    return new Promise( ( resolve, reject ) => {
        const tx = db.transaction( STORE_NAME, "readwrite" );
        const req = tx.objectStore( STORE_NAME ).add( record );
        req.onsuccess = () => resolve( req.result );
        req.onerror = () => reject( req.error );
    } );
}

/**
 * 既存レコードのorderのみを更新する（blob等は保持する）
 * @param {number} id
 * @param {number} order
 */
async function dbUpdateOrder( id, order ){
    const db = await openDB();
    return new Promise( ( resolve, reject ) => {
        const tx = db.transaction( STORE_NAME, "readwrite" );
        const store = tx.objectStore( STORE_NAME );
        const getReq = store.get( id );
        getReq.onsuccess = () => {
            const record = getReq.result;
            if( !record ){
                resolve();
                return;
            }
            record.order = order;
            const putReq = store.put( record );
            putReq.onsuccess = () => resolve();
            putReq.onerror = () => reject( putReq.error );
        };
        getReq.onerror = () => reject( getReq.error );
    } );
}

/**
 * 指定idのレコードを削除する
 * @param {number} id
 */
async function dbDelete( id ){
    const db = await openDB();
    return new Promise( ( resolve, reject ) => {
        const tx = db.transaction( STORE_NAME, "readwrite" );
        const req = tx.objectStore( STORE_NAME ).delete( id );
        req.onsuccess = () => resolve();
        req.onerror = () => reject( req.error );
    } );
}

/** 全レコードを削除する */
async function dbClear(){
    const db = await openDB();
    return new Promise( ( resolve, reject ) => {
        const tx = db.transaction( STORE_NAME, "readwrite" );
        const req = tx.objectStore( STORE_NAME ).clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject( req.error );
    } );
}

/**
 * order順で全レコードを取得する
 * @returns {Promise<Array>}
 */
async function dbGetAllOrdered(){
    const db = await openDB();
    return new Promise( ( resolve, reject ) => {
        const tx = db.transaction( STORE_NAME, "readonly" );
        const index = tx.objectStore( STORE_NAME ).index( "order" );
        const req = index.getAll();
        req.onsuccess = () => resolve( req.result );
        req.onerror = () => reject( req.error );
    } );
}

/* ==================== 描画 ==================== */

/**
 * 画像をCanvasに描画する
 * @param {HTMLImageElement} img 描画する画像
 */
function drawImage( img ){
    const canvas = document.querySelector( "#canvas" );
    const ctx = canvas.getContext( "2d" );
    const scaleMode = document.querySelector( "#scale-mode" ).value;
    const maxWidth = parseInt( document.querySelector( "#max-width" ).value, 10 ) || 640;
    const maxHeight = parseInt( document.querySelector( "#max-height" ).value, 10 ) || 480;

    let canvasW, canvasH, drawX, drawY, drawW, drawH;
    let srcX = 0, srcY = 0, srcW = img.naturalWidth, srcH = img.naturalHeight;

    if( scaleMode === "original" ){
        canvasW = img.naturalWidth;
        canvasH = img.naturalHeight;
        drawX = 0;
        drawY = 0;
        drawW = img.naturalWidth;
        drawH = img.naturalHeight;
    }else if( scaleMode === "stretch" ){
        canvasW = maxWidth;
        canvasH = maxHeight;
        drawX = 0;
        drawY = 0;
        drawW = maxWidth;
        drawH = maxHeight;
    }else if( scaleMode === "fit" ){
        const ratio = Math.min( maxWidth / img.naturalWidth, maxHeight / img.naturalHeight );
        drawW = Math.round( img.naturalWidth * ratio );
        drawH = Math.round( img.naturalHeight * ratio );
        canvasW = drawW;
        canvasH = drawH;
        drawX = 0;
        drawY = 0;
    }else{ // fill (crop)
        const ratio = Math.max( maxWidth / img.naturalWidth, maxHeight / img.naturalHeight );
        canvasW = maxWidth;
        canvasH = maxHeight;
        drawX = 0;
        drawY = 0;
        drawW = maxWidth;
        drawH = maxHeight;
        // ソース領域を中央クロップ
        srcW = maxWidth / ratio;
        srcH = maxHeight / ratio;
        srcX = (img.naturalWidth - srcW) / 2;
        srcY = (img.naturalHeight - srcH) / 2;
    }

    canvas.width = canvasW;
    canvas.height = canvasH;
    ctx.fillStyle = "black";
    ctx.fillRect( 0, 0, canvasW, canvasH );
    ctx.drawImage( img, srcX, srcY, srcW, srcH, drawX, drawY, drawW, drawH );
}

/** Canvasを初期状態（未選択の案内表示）に戻す */
function clearCanvas(){
    const canvas = document.querySelector( "#canvas" );
    const ctx = canvas.getContext( "2d" );
    canvas.width = 640;
    canvas.height = 480;
    ctx.fillStyle = "#222";
    ctx.fillRect( 0, 0, canvas.width, canvas.height );
    ctx.fillStyle = "#888";
    ctx.font = '20px sans-serif';
    ctx.textAlign = "center";
    ctx.fillText( "画像を選択してください", canvas.width / 2, canvas.height / 2 );
}

/* ==================== 画像の読み込み・復元 ==================== */

/**
 * 画像ファイル群を読み込んでリストに追加し、DBにも保存する
 * @param {FileList|File[]} fileList
 */
async function loadFiles( fileList ){
    const files = Array.from( fileList );
    let maxOrder = images.reduce( ( m, e ) => Math.max( m, e.order ?? -1 ), -1 );

    for( const file of files ){
        maxOrder++;
        const order = maxOrder;
        const url = URL.createObjectURL( file );
        const img = new Image();
        const entry = {id: null, order, file, blob: file, img: null, url};
        images.push( entry );
        renderThumbnailList();

        try{
            const id = await dbAdd( {order, name: file.name, type: file.type, blob: file} );
            entry.id = id;
        }catch( e ){
            console.error( "画像の保存に失敗しました", e );
        }

        await new Promise( ( resolve ) => {
            img.onload = () => {
                entry.img = img;
                // 最初の1枚が読み込まれたら表示する（まだ何も表示していない場合）
                if( currentIndex === -1 ){
                    showImage( images.indexOf( entry ) );
                }
                updateUI();
                renderThumbnailList();
                resolve();
            };
            img.onerror = () => resolve();
            img.src = url;
        } );
    }
}

/** ページ読み込み時にIndexedDBから画像一覧を復元する */
async function restoreFromDB(){
    let records;
    try{
        records = await dbGetAllOrdered();
    }catch( e ){
        console.error( "画像の復元に失敗しました", e );
        return;
    }

    await Promise.all( records.map( ( rec ) => new Promise( ( resolve ) => {
        const url = URL.createObjectURL( rec.blob );
        const img = new Image();
        // 復元時はFileオブジェクトが無いためname/typeのみ持つ疑似ファイル情報を使う
        const entry = {id: rec.id, order: rec.order, file: {name: rec.name, type: rec.type}, blob: rec.blob, img: null, url};
        images.push( entry );
        img.onload = () => {
            entry.img = img;
            if( currentIndex === -1 ){
                showImage( images.indexOf( entry ) );
            }
            renderThumbnailList();
            resolve();
        };
        img.onerror = () => {
            console.error( "画像の復元に失敗しました", rec.name );
            resolve();
        };
        img.src = url;
    } ) ) );

    renderThumbnailList();
}

/**
 * 指定インデックスの画像を削除する（DBからも削除）
 * @param {number} index
 */
async function deleteImage( index ){
    const entry = images[index];
    if( !entry ) return;

    if( entry.id != null ){
        try{
            await dbDelete( entry.id );
        }catch( e ){
            console.error( "画像の削除に失敗しました", e );
        }
    }
    URL.revokeObjectURL( entry.url );
    images.splice( index, 1 );

    if( images.length === 0 ){
        currentIndex = -1;
        clearCanvas();
    }else if( currentIndex === index ){
        currentIndex = -1;
        showImage( Math.min( index, images.length - 1 ) );
    }else if( currentIndex > index ){
        currentIndex--;
    }

    updateUI();
    renderThumbnailList();
}

/** すべての画像を削除する（DBもクリア） */
async function clearAllImages(){
    try{
        await dbClear();
    }catch( e ){
        console.error( "画像の全削除に失敗しました", e );
    }
    images.forEach( ( e ) => URL.revokeObjectURL( e.url ) );
    images = [];
    currentIndex = -1;
    clearCanvas();
    updateUI();
    renderThumbnailList();
}

/**
 * 画像の並び順を入れ替える（DBのorderも更新する）
 * @param {number} fromIndex
 * @param {number} toIndex
 */
async function moveImage( fromIndex, toIndex ){
    if( fromIndex < 0 || fromIndex >= images.length ) return;
    if( toIndex < 0 || toIndex >= images.length ) return;
    if( fromIndex === toIndex ) return;

    const currentEntry = currentIndex >= 0 ? images[currentIndex] : null;

    const [moved] = images.splice( fromIndex, 1 );
    images.splice( toIndex, 0, moved );

    if( currentEntry ){
        currentIndex = images.indexOf( currentEntry );
    }

    const updates = [];
    images.forEach( ( entry, idx ) => {
        entry.order = idx;
        if( entry.id != null ){
            updates.push( dbUpdateOrder( entry.id, idx ) );
        }
    } );

    try{
        await Promise.all( updates );
    }catch( e ){
        console.error( "並び順の保存に失敗しました", e );
    }

    updateUI();
    renderThumbnailList();
}

/**
 * 指定インデックスの画像を表示する
 * @param {number} index
 */
function showImage( index ){
    if( images.length === 0 ) return;
    if( index < 0 ) index = images.length - 1;
    if( index >= images.length ) index = 0;

    const entry = images[index];
    if( !entry || !entry.img ) return;

    currentIndex = index;
    drawImage( entry.img );
    updateUI();
    updateMediaSessionMetadata();
    renderThumbnailList();
}

/** 前の画像を表示する */
function showPrevImage(){
    if( images.length === 0 ) return;
    showImage( currentIndex - 1 );
}

/** 次の画像を表示する */
function showNextImage(){
    if( images.length === 0 ) return;
    showImage( currentIndex + 1 );
}

/** 現在の画像を再描画（スケール設定変更時など） */
function redraw(){
    if( currentIndex >= 0 && images[currentIndex] && images[currentIndex].img ){
        drawImage( images[currentIndex].img );
    }
}

/** ボタンやラベルなどのUI状態を更新する */
function updateUI(){
    const label = document.querySelector( "#image-label" );
    const btnPrev = document.querySelector( "#btn-prev" );
    const btnNext = document.querySelector( "#btn-next" );
    const btnPinp = document.querySelector( "#btn-pinp" );
    const btnClearAll = document.querySelector( "#btn-clear-all" );

    if( btnClearAll ) btnClearAll.disabled = images.length === 0;

    if( images.length === 0 || currentIndex < 0 ){
        label.textContent = "画像未選択";
        btnPrev.disabled = true;
        btnNext.disabled = true;
        btnPinp.disabled = true;
        return;
    }

    const entry = images[currentIndex];
    label.textContent = `${currentIndex + 1} / ${images.length} : ${entry.file.name}`;
    btnPrev.disabled = images.length <= 1;
    btnNext.disabled = images.length <= 1;
    btnPinp.disabled = false;
}

/* ==================== サムネイル一覧 ==================== */

/** ドラッグ中の元インデックスを保持する */
let dragSourceIndex = -1;

/** サムネイル一覧を描画する */
function renderThumbnailList(){
    const container = document.querySelector( "#thumbnail-list" );
    if( !container ) return;
    container.innerHTML = "";

    images.forEach( ( entry, index ) => {
        const item = document.createElement( "div" );
        item.className = "thumbnail-item" + (index === currentIndex ? " selected" : "");
        item.draggable = true;
        item.dataset.index = String( index );
        item.title = entry.file.name;

        const img = document.createElement( "img" );
        img.className = "thumbnail-img";
        img.src = entry.url;
        img.alt = entry.file.name;
        item.appendChild( img );

        const name = document.createElement( "div" );
        name.className = "thumbnail-name";
        name.textContent = entry.file.name;
        item.appendChild( name );

        const delBtn = document.createElement( "button" );
        delBtn.type = "button";
        delBtn.className = "thumbnail-delete";
        delBtn.textContent = "✕";
        delBtn.title = "この画像を削除";
        delBtn.addEventListener( "click", ( ev ) => {
            ev.stopPropagation();
            runImageOperation( () => deleteImage( index ) );
        } );
        item.appendChild( delBtn );

        item.addEventListener( "click", () => {
            showImage( index );
        } );

        item.addEventListener( "dragstart", ( ev ) => {
            dragSourceIndex = index;
            ev.dataTransfer.effectAllowed = "move";
            ev.dataTransfer.setData( "text/plain", String( index ) );
            item.classList.add( "dragging" );
        } );
        item.addEventListener( "dragend", () => {
            dragSourceIndex = -1;
            item.classList.remove( "dragging" );
        } );
        item.addEventListener( "dragover", ( ev ) => {
            ev.preventDefault();
            ev.dataTransfer.dropEffect = "move";
            item.classList.add( "drag-over" );
        } );
        item.addEventListener( "dragleave", () => {
            item.classList.remove( "drag-over" );
        } );
        item.addEventListener( "drop", ( ev ) => {
            ev.preventDefault();
            item.classList.remove( "drag-over" );
            const fromIndex = dragSourceIndex >= 0
                ? dragSourceIndex
                : parseInt( ev.dataTransfer.getData( "text/plain" ), 10 );
            const toIndex = index;
            if( !isNaN( fromIndex ) && fromIndex !== toIndex ){
                runImageOperation( () => moveImage( fromIndex, toIndex ) );
            }
        } );

        container.appendChild( item );
    } );
}

/** Media Session APIのメタデータを更新する */
function updateMediaSessionMetadata(){
    if( !("mediaSession" in navigator) ) return;

    const entry = images[currentIndex];
    if( !entry ) return;

    navigator.mediaSession.metadata = new MediaMetadata( {
        title: entry.file.name,
        artist: `${currentIndex + 1} / ${images.length}`,
        album: "FF14 Sticky Image.js",
        artwork: [
            {src: entry.url, sizes: "512x512", type: entry.file.type || "image/png"},
        ],
    } );
}

/** Media Session APIのアクションハンドラを設定する */
function setupMediaSession(){
    if( !( "mediaSession" in navigator ) ) return;

    navigator.mediaSession.metadata = new MediaMetadata({
        title: 'ライブ配信中',
        artist: 'ユーザー名',
        album: 'WebRTC 通信',
    });
    navigator.mediaSession.playbackState = "playing";

    navigator.mediaSession.setActionHandler( "previoustrack", () => {
        showPrevImage();
    } );
    navigator.mediaSession.setActionHandler( "nexttrack", () => {
        showNextImage();
    } );
}

async function runImageOperation( operation ){
    const main = document.querySelector( "main" );
    main.inert = true;
    try{
        await operation();
    }finally{
        main.inert = false;
    }
}

window.addEventListener( "load", () => {
    const canvas = document.querySelector( "#canvas" );
    const video = document.querySelector( "#video" );

    // 初期の空Canvasを用意
    clearCanvas();

    video.srcObject = canvas.captureStream();
    video.muted = true;
    video.play();

    // let dummy = document.querySelector( "#dummy-video" );
    // dummy.muted = true;
    // dummy.play();

    setupMediaSession();

    document.querySelector( "#image-file" ).addEventListener( "change", ( ev ) => {
        const files = ev.target.files;
        if( files && files.length > 0 ){
            runImageOperation( () => loadFiles( files ) );
        }
        ev.target.value = "";
    } );

    document.querySelector( "#scale-mode" ).addEventListener( "change", redraw );
    document.querySelector( "#max-width" ).addEventListener( "change", redraw );
    document.querySelector( "#max-height" ).addEventListener( "change", redraw );

    document.querySelector( "#btn-prev" ).addEventListener( "click", showPrevImage );
    document.querySelector( "#btn-next" ).addEventListener( "click", showNextImage );
    document.querySelector( "#btn-save" ).addEventListener( "click", () => runImageOperation( saveSnapshot ) );
    document.querySelector( "#btn-load" ).addEventListener( "click", () => runImageOperation( loadSnapshot ) );

    document.querySelector( "#btn-pinp" ).addEventListener( "click", () => {
        video.requestPictureInPicture();
    } );

    const btnClearAll = document.querySelector( "#btn-clear-all" );
    if( btnClearAll ){
        btnClearAll.addEventListener( "click", () => {
            if( images.length === 0 ) return;
            if( confirm( "すべての画像を削除します。よろしいですか？" ) ){
                runImageOperation( clearAllImages );
            }
        } );
    }

    // IndexedDBから前回の画像一覧を復元する
    runImageOperation( async () => {
        await restoreFromDB();
        try{
            updateSnapshots( await getSnapshots() );
        }catch( error ){
            snapshotError( error );
        }
    } );
} );
