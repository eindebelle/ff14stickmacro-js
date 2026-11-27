let FONT = '24px "M PLUS 1p"';
const STORAGE_KEY = "ff14stickmacro.savedMacros";

function read_saved_macros(){
    const stored = localStorage.getItem( STORAGE_KEY );
    if( stored === null ){
        return [];
    }
    const macros = JSON.parse( stored );
    if( !Array.isArray( macros ) || !macros.every( ( item ) =>
        item && typeof item.name === "string" && item.name.trim() !== "" &&
        typeof item.macro === "string" && typeof item.position === "string" &&
        typeof item.keyword === "string"
    ) ){
        throw new Error( "保存データの形式が正しくありません。" );
    }
    return macros;
}

function update_saved_macros( macros, selectedName = "" ){
    const select = document.querySelector( "#saved-macros" );
    select.replaceChildren( new Option( "選択してください", "" ) );
    for( const macro of macros ){
        select.add( new Option( macro.name, macro.name ) );
    }
    select.value = selectedName;
}

function storage_error( error ){
    console.error( "マクロの保存データを操作できませんでした。", error );
    alert( "マクロの保存データを操作できませんでした。ブラウザの保存設定や保存データを確認してください。" );
}

function save_macro(){
    const name = document.querySelector( "#save-name" ).value.trim();
    if( !name ){
        alert( "保存名を入力してください。" );
        return;
    }
    try{
        const macros = read_saved_macros();
        const index = macros.findIndex( ( item ) => item.name === name );
        if( index !== -1 && !confirm( `「${name}」を上書きしますか？` ) ){
            return;
        }
        const macro = {
            name,
            macro: document.querySelector( "#macro" ).value,
            position: document.querySelector( "#position" ).value,
            keyword: document.querySelector( "#keyword" ).value
        };
        if( index === -1 ){
            macros.push( macro );
        }else{
            macros[index] = macro;
        }
        localStorage.setItem( STORAGE_KEY, JSON.stringify( macros ) );
        document.querySelector( "#save-name" ).value = name;
        update_saved_macros( macros, name );
    }catch( error ){
        storage_error( error );
    }
}

function load_macro(){
    const name = document.querySelector( "#saved-macros" ).value;
    if( !name ){
        alert( "読み込むマクロを選択してください。" );
        return;
    }
    let macros;
    try{
        macros = read_saved_macros();
    }catch( error ){
        storage_error( error );
        return;
    }
    const macro = macros.find( ( item ) => item.name === name );
    if( !macro ){
        alert( "選択したマクロが見つかりません。ページを再読み込みしてください。" );
        return;
    }
    document.querySelector( "#macro" ).value = macro.macro;
    document.querySelector( "#position" ).value = macro.position;
    document.querySelector( "#keyword" ).value = macro.keyword;
    document.querySelector( "#save-name" ).value = macro.name;
    draw();
}

/**
 * 指定キーワードをハイライトしながら1行表示する
 * @param ctx Canvasの2Dコンテキスト
 * @param text{string} 描画するテキスト
 * @param pos{Array<string>} ハイライトするキーワード配列
 * @param y 描画Y座標
 */
function draw_1line( ctx, text, pos, y ){
    let resultArray = [];
    let regex;
    if( pos.join( "" ) !== "" ){
        regex = new RegExp( `(${pos.join("|")})` );
        resultArray = text.split( regex );
    }else{
        resultArray.push( text );
        regex = new RegExp( "(foobarbaz)" );
    }
    ctx.font = FONT;
    let x = 10;
    for( let r of resultArray ){
        ctx.fillStyle = !r.match( regex ) ? '#67c4ea' : '#f5608c';
        ctx.fillText( r, x, y );
        let width = ctx.measureText( r ).width;
        x += width;
    }
}


function get_common_prefix( text ){
    let lines = text.split( '\n' );
    let str1 = lines[0];
    // 最初の5行くらいを見て取り除くべき共通の行頭テキストを返す
    let head = lines.slice(1,6);
    let result = "";
    for( let i = 1; i < str1.length; i++ ){
        let substr = str1.substring( 0, i );
        if( head.every( ( s ) => s.indexOf( substr ) >= 0 ) ){
            result = substr;
        }
    }
    return result;
}

function draw(){
    // let canvas = document.createElement( "canvas" );
    let canvas = document.querySelector( "#canvas" );
    let ctx = canvas.getContext( '2d' );
    let position = document.querySelector( "#position" ).value;
    // let macro = sample_macro;
    let macro = document.querySelector( "#macro" ).value;

    // チャットログからコピペするときにいろいろと付く行頭の余計なものを削除
    macro = macro.replace( /^\s*/, "" );
    macro = macro.replace( /^\[\d+:\d+\]\s*/gm, "" );   // 行頭の時刻を削除
    let prefix = get_common_prefix( macro );
    if( prefix ){
        macro = macro.replace( new RegExp( `\^.*${prefix}`, 'gm' ), "" );
    }

    // テキストの幅と高さを計算
    ctx.font = FONT;
    ctx.fillStyle = 'white';
    let lines = macro.split( '\n' );
    let maxWidth = 0;
    let lineHeight = 34; // フォントサイズに基づく行の高さ
    let totalHeight = lines.length * lineHeight;

    for( let i = 0; i < lines.length; i++ ){
        let width = ctx.measureText( lines[i] ).width;
        if( width > maxWidth ){
            maxWidth = width;
        }
    }

    // Canvasのサイズをテキストの幅と高さに合わせて調整
    canvas.width = maxWidth + 20; // テキストの幅に余白を加える
    canvas.height = totalHeight + 20; // テキストの高さに余白を加える
    ctx.fillStyle = 'black';
    ctx.fillRect( 0, 0, canvas.width, canvas.height );

    // テキストを描画
    let keyword = [position]
    // if( position.match( /^D/ ) ){
    //     keyword.push( "DPS" );
    // }
    if( document.querySelector( "#keyword" ).value ){
        keyword.push( document.querySelector( "#keyword" ).value );
    }

    let y = 30; // 初期のy座標
    for( let i = 0; i < lines.length; i++ ){
        draw_1line( ctx, lines[i], keyword, y );
        y += lineHeight; // 次の行のy座標を更新
    }
}


window.addEventListener( "load", ( ev ) => {
    document.querySelector( "#btn-save" ).addEventListener( "click", save_macro );
    document.querySelector( "#btn-load" ).addEventListener( "click", load_macro );
    try{
        update_saved_macros( read_saved_macros() );
    }catch( error ){
        storage_error( error );
    }

    let video = document.querySelector( "#video" );
    video.srcObject = document.querySelector( "#canvas" ).captureStream();
    video.muted = true;
    video.play();

    draw();

    document.querySelector( "#macro" ).addEventListener( "input", ( ev ) => {
        draw();
    } );
    document.querySelector( "#position" ).addEventListener( "change", ( ev ) => {
        draw();
    } );
    document.querySelector( "#keyword" ).addEventListener( "change", ( ev ) => {
        draw();
    } );
    document.querySelector( "#btn-pinp" ).addEventListener( 'click', () => {
        const video = document.querySelector( "#video" );
        video.requestPictureInPicture();
    } );
} );
