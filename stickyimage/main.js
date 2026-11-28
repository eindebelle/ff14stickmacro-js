let current_image = null;

function draw(){
    const canvas = document.querySelector( "#canvas" );
    const ctx = canvas.getContext( "2d" );
    if( !current_image ){
        canvas.width = 400;
        canvas.height = 100;
        ctx.fillStyle = "black";
        ctx.fillRect( 0, 0, canvas.width, canvas.height );
        ctx.font = '24px "M PLUS 1p"';
        ctx.fillStyle = "#67c4ea";
        ctx.fillText( "画像を選択してください", 10, 55 );
        return;
    }
    const mode = document.querySelector( "#scale-mode" ).value;
    const maxWidth = Math.max( 100, Number( document.querySelector( "#max-width" ).value ) || 800 );
    let scale = 1;
    if( mode === "fit" && current_image.width > maxWidth ){
        scale = maxWidth / current_image.width;
    }
    canvas.width = Math.round( current_image.width * scale );
    canvas.height = Math.round( current_image.height * scale );
    ctx.drawImage( current_image, 0, 0, canvas.width, canvas.height );
}

function load_image_blob( blob ){
    if( !blob || !blob.type.startsWith( "image/" ) ){
        return;
    }
    const url = URL.createObjectURL( blob );
    const img = new Image();
    img.onload = () => {
        URL.revokeObjectURL( url );
        current_image = img;
        draw();
    };
    img.onerror = () => {
        URL.revokeObjectURL( url );
        alert( "画像を読み込めませんでした。" );
    };
    img.src = url;
}

window.addEventListener( "load", () => {
    const video = document.querySelector( "#video" );
    video.srcObject = document.querySelector( "#canvas" ).captureStream();
    video.muted = true;
    video.play();

    draw();

    document.querySelector( "#image-file" ).addEventListener( "change", ( ev ) => {
        load_image_blob( ev.target.files[0] );
    } );
    document.querySelector( "#scale-mode" ).addEventListener( "change", draw );
    document.querySelector( "#max-width" ).addEventListener( "input", draw );
    document.addEventListener( "paste", ( ev ) => {
        const item = [...ev.clipboardData.items].find( ( i ) => i.type.startsWith( "image/" ) );
        if( item ){
            load_image_blob( item.getAsFile() );
        }
    } );
    document.addEventListener( "dragover", ( ev ) => ev.preventDefault() );
    document.addEventListener( "drop", ( ev ) => {
        ev.preventDefault();
        load_image_blob( ev.dataTransfer.files[0] );
    } );
    document.querySelector( "#btn-pinp" ).addEventListener( "click", () => {
        video.requestPictureInPicture();
    } );
} );
