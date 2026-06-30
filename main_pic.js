/** 現在読み込まれている画像 */
let currentImage = null;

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
 * 画像ファイルを読み込んでCanvasに描画する
 * @param {File} file
 */
function loadAndDraw( file ){
    const url = URL.createObjectURL( file );
    const img = new Image();
    img.onload = () => {
        currentImage = img;
        drawImage( img );
        URL.revokeObjectURL( url );
    };
    img.src = url;
}

/** 再描画（スケール設定変更時など） */
function redraw(){
    if( currentImage ){
        drawImage( currentImage );
    }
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

    document.querySelector( "#image-file" ).addEventListener( "change", ( ev ) => {
        const file = ev.target.files[0];
        if( file ){
            loadAndDraw( file );
            document.querySelector( "#btn-pinp" ).disabled = false;
        }
    } );

    document.querySelector( "#scale-mode" ).addEventListener( "change", redraw );
    document.querySelector( "#max-width" ).addEventListener( "change", redraw );
    document.querySelector( "#max-height" ).addEventListener( "change", redraw );

    document.querySelector( "#btn-pinp" ).addEventListener( "click", () => {
        video.requestPictureInPicture();
    } );
} );
