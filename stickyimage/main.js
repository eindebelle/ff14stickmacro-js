let current_image = null;
const COLORS = [
    ["白", "#ffffff"], ["黒", "#000000"], ["赤", "#ff2020"], ["橙", "#ff9a00"],
    ["黄", "#ffe600"], ["緑", "#20c020"], ["青", "#2080ff"], ["藍", "#3a2fa8"], ["紫", "#a030d0"]
];
let pen_color = COLORS[2][1];
let strokes = [];       // {color, width, points:[[x,y]]} 座標は元画像のピクセル基準
let history = [];       // 元に戻す用のストローク配列スナップショット
let drawing = null;
let view_scale = 1;
let hovered_stroke = null;
let focused_stroke = null;

function snapshot(){
    history.push( strokes.map( ( s ) => s ) );
}

function commit( next ){
    snapshot();
    strokes = next;
    refresh_ui();
    draw();
}

function undo(){
    if( history.length ){
        strokes = history.pop();
        refresh_ui();
        draw();
    }
}

function refresh_ui(){
    hovered_stroke = null;
    focused_stroke = null;
    document.querySelector( "#btn-undo" ).disabled = history.length === 0;
    document.querySelector( "#btn-clear" ).disabled = strokes.length === 0;
    const list = document.querySelector( "#stroke-list" );
    list.replaceChildren( ...strokes.map( ( s, i ) => {
        const li = document.createElement( "li" );
        const sw = document.createElement( "span" );
        sw.className = "swatch";
        sw.style.background = s.color;
        const btn = document.createElement( "button" );
        btn.type = "button";
        btn.textContent = "削除";
        btn.setAttribute( "aria-label", `ストローク${i + 1}を削除` );
        btn.addEventListener( "click", () => commit( strokes.filter( ( _, j ) => j !== i ) ) );
        li.addEventListener( "pointerenter", ( ev ) => {
            if( ev.pointerType === "mouse" ){
                hovered_stroke = s;
                draw_highlight();
            }
        } );
        li.addEventListener( "pointerleave", ( ev ) => {
            if( ev.pointerType === "mouse" ){
                hovered_stroke = null;
                draw_highlight();
            }
        } );
        btn.addEventListener( "focus", () => {
            focused_stroke = s;
            draw_highlight();
        } );
        btn.addEventListener( "blur", () => {
            focused_stroke = null;
            draw_highlight();
        } );
        li.append( sw, `ストローク${i + 1}`, btn );
        return li;
    } ) );
}

function draw_stroke( ctx, s ){
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = ctx.lineJoin = "round";
    const p = s.points;
    if( p.length === 1 ){
        ctx.beginPath();
        ctx.arc( p[0][0], p[0][1], s.width / 2, 0, Math.PI * 2 );
        ctx.fill();
        return;
    }
    ctx.beginPath();
    ctx.moveTo( p[0][0], p[0][1] );
    for( const q of p.slice( 1 ) ){
        ctx.lineTo( q[0], q[1] );
    }
    ctx.stroke();
}

function draw_highlight(){
    const canvas = document.querySelector( "#canvas" );
    const overlay = document.querySelector( "#stroke-highlight" );
    if( overlay.width !== canvas.width || overlay.height !== canvas.height ){
        overlay.width = canvas.width;
        overlay.height = canvas.height;
    }
    const ctx = overlay.getContext( "2d" );
    ctx.clearRect( 0, 0, overlay.width, overlay.height );
    const stroke = hovered_stroke || focused_stroke;
    if( !current_image || !stroke ){
        return;
    }
    ctx.save();
    ctx.scale( view_scale, view_scale );
    draw_stroke( ctx, { ...stroke, color: "#000000", width: stroke.width + 8 / view_scale } );
    draw_stroke( ctx, { ...stroke, color: "#ffffff", width: stroke.width + 4 / view_scale } );
    draw_stroke( ctx, stroke );
    ctx.restore();
}

function canvas_point( ev ){
    const canvas = document.querySelector( "#canvas" );
    const r = canvas.getBoundingClientRect();
    return [ ( ev.clientX - r.left ) * canvas.width / r.width / view_scale, ( ev.clientY - r.top ) * canvas.height / r.height / view_scale ];
}

function setup_pen(){
    const box = document.querySelector( "#pen-colors" );
    for( const [name, color] of COLORS ){
        const b = document.createElement( "button" );
        b.type = "button";
        b.title = name;
        b.style.background = color;
        b.classList.toggle( "active", color === pen_color );
        b.addEventListener( "click", () => {
            pen_color = color;
            box.querySelectorAll( "button" ).forEach( ( x ) => x.classList.toggle( "active", x === b ) );
        } );
        box.append( b );
    }
    const canvas = document.querySelector( "#canvas" );
    canvas.addEventListener( "pointerdown", ( ev ) => {
        if( !current_image || ( ev.pointerType === "mouse" && ev.button !== 0 ) ){
            return;
        }
        canvas.setPointerCapture( ev.pointerId );
        const scale = canvas.width / canvas.getBoundingClientRect().width / view_scale;
        drawing = { color: pen_color, width: Number( document.querySelector( "#pen-width" ).value ) * scale, points: [canvas_point( ev )] };
        draw();
    } );
    canvas.addEventListener( "pointermove", ( ev ) => {
        if( drawing ){
            drawing.points.push( canvas_point( ev ) );
            draw();
        }
    } );
    const finish = () => {
        if( drawing ){
            const s = drawing;
            drawing = null;
            commit( [...strokes, s] );
        }
    };
    canvas.addEventListener( "pointerup", finish );
    canvas.addEventListener( "pointercancel", finish );
    document.querySelector( "#btn-undo" ).addEventListener( "click", undo );
    document.querySelector( "#btn-clear" ).addEventListener( "click", () => commit( [] ) );
    document.addEventListener( "keydown", ( ev ) => {
        if( ( ev.ctrlKey || ev.metaKey ) && ev.key === "z" && !/INPUT|TEXTAREA|SELECT/.test( ev.target.tagName ) ){
            ev.preventDefault();
            undo();
        }
    } );
    refresh_ui();
}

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
        draw_highlight();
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
    view_scale = scale;
    ctx.drawImage( current_image, 0, 0, canvas.width, canvas.height );
    ctx.save();
    ctx.scale( scale, scale );
    for( const s of drawing ? [...strokes, drawing] : strokes ){
        draw_stroke( ctx, s );
    }
    ctx.restore();
    draw_highlight();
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

    setup_pen();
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
