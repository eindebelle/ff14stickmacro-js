/** 読み込まれた画像一覧（{ file, img, url } の配列） */
let images = [];
/** 現在表示中の画像インデックス */
let currentIndex = -1;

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
        drawX = 0; drawY = 0;
        drawW = img.naturalWidth; drawH = img.naturalHeight;
    } else if( scaleMode === "stretch" ){
        canvasW = maxWidth;
        canvasH = maxHeight;
        drawX = 0; drawY = 0;
        drawW = maxWidth; drawH = maxHeight;
    } else if( scaleMode === "fit" ){
        const ratio = Math.min( maxWidth / img.naturalWidth, maxHeight / img.naturalHeight );
        drawW = Math.round( img.naturalWidth * ratio );
        drawH = Math.round( img.naturalHeight * ratio );
        canvasW = drawW;
        canvasH = drawH;
        drawX = 0; drawY = 0;
    } else { // fill (crop)
        const ratio = Math.max( maxWidth / img.naturalWidth, maxHeight / img.naturalHeight );
        const scaledW = img.naturalWidth * ratio;
        const scaledH = img.naturalHeight * ratio;
        canvasW = maxWidth;
        canvasH = maxHeight;
        drawX = 0; drawY = 0;
        drawW = maxWidth; drawH = maxHeight;
        // ソース領域を中央クロップ
        srcW = maxWidth / ratio;
        srcH = maxHeight / ratio;
        srcX = ( img.naturalWidth - srcW ) / 2;
        srcY = ( img.naturalHeight - srcH ) / 2;
    }

    canvas.width = canvasW;
    canvas.height = canvasH;
    ctx.fillStyle = "black";
    ctx.fillRect( 0, 0, canvasW, canvasH );
    ctx.drawImage( img, srcX, srcY, srcW, srcH, drawX, drawY, drawW, drawH );
}

/**
 * 画像ファイル群を読み込んでリストに追加する
 * @param {FileList|File[]} fileList
 */
function loadFiles( fileList ){
    const files = Array.from( fileList );
    let loadedCount = 0;
    const startIndex = images.length;

    files.forEach( ( file ) => {
        const url = URL.createObjectURL( file );
        const img = new Image();
        const entry = { file, img: null, url };
        images.push( entry );
        img.onload = () => {
            entry.img = img;
            loadedCount++;
            // 最初の1枚が読み込まれたら表示する（まだ何も表示していない場合）
            if( currentIndex === -1 ){
                showImage( startIndex );
            }
        };
        img.src = url;
    } );
}

/**
 * 指定インデックスの画像を表示する
 * @param {number} index
 */
function showImage( index ){
    if( images.length === 0 ) return;
    if( index < 0 ) index = images.length - 1;
    if( index >= images.length ) index = 0;

    const entry = images[ index ];
    if( !entry || !entry.img ) return;

    currentIndex = index;
    drawImage( entry.img );
    updateUI();
    updateMediaSessionMetadata();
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
    if( currentIndex >= 0 && images[ currentIndex ] && images[ currentIndex ].img ){
        drawImage( images[ currentIndex ].img );
    }
}

/** ボタンやラベルなどのUI状態を更新する */
function updateUI(){
    const label = document.querySelector( "#image-label" );
    const btnPrev = document.querySelector( "#btn-prev" );
    const btnNext = document.querySelector( "#btn-next" );
    const btnPinp = document.querySelector( "#btn-pinp" );

    if( images.length === 0 || currentIndex < 0 ){
        label.textContent = "画像未選択";
        btnPrev.disabled = true;
        btnNext.disabled = true;
        btnPinp.disabled = true;
        return;
    }

    const entry = images[ currentIndex ];
    label.textContent = `${ currentIndex + 1 } / ${ images.length } : ${ entry.file.name }`;
    btnPrev.disabled = images.length <= 1;
    btnNext.disabled = images.length <= 1;
    btnPinp.disabled = false;
}

/** Media Session APIのメタデータを更新する */
function updateMediaSessionMetadata(){
    if( !( "mediaSession" in navigator ) ) return;

    const entry = images[ currentIndex ];
    if( !entry ) return;

    navigator.mediaSession.metadata = new MediaMetadata( {
        title: entry.file.name,
        artist: `${ currentIndex + 1 } / ${ images.length }`,
        album: "FF14 Sticky Image.js",
        artwork: [
            { src: entry.url, sizes: "512x512", type: entry.file.type || "image/png" },
        ],
    } );
}

/** Media Session APIのアクションハンドラを設定する */
function setupMediaSession(){
    if( !( "mediaSession" in navigator ) ) return;

    navigator.mediaSession.setActionHandler( "previoustrack", () => {
        showPrevImage();
    } );
    navigator.mediaSession.setActionHandler( "nexttrack", () => {
        showNextImage();
    } );
}

window.addEventListener( "load", () => {
    const canvas = document.querySelector( "#canvas" );
    const video = document.querySelector( "#video" );

    // 初期の空Canvasを用意
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext( "2d" );
    ctx.fillStyle = "#222";
    ctx.fillRect( 0, 0, canvas.width, canvas.height );
    ctx.fillStyle = "#888";
    ctx.font = '20px sans-serif';
    ctx.textAlign = "center";
    ctx.fillText( "画像を選択してください", canvas.width / 2, canvas.height / 2 );

    video.srcObject = canvas.captureStream();
    video.muted = true;
    video.play();

    setupMediaSession();

    document.querySelector( "#image-file" ).addEventListener( "change", ( ev ) => {
        const files = ev.target.files;
        if( files && files.length > 0 ){
            loadFiles( files );
        }
        ev.target.value = "";
    } );

    document.querySelector( "#scale-mode" ).addEventListener( "change", redraw );
    document.querySelector( "#max-width" ).addEventListener( "change", redraw );
    document.querySelector( "#max-height" ).addEventListener( "change", redraw );

    document.querySelector( "#btn-prev" ).addEventListener( "click", showPrevImage );
    document.querySelector( "#btn-next" ).addEventListener( "click", showNextImage );

    document.querySelector( "#btn-pinp" ).addEventListener( "click", () => {
        video.requestPictureInPicture();
    } );
} );



