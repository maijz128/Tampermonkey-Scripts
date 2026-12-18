// ==UserScript==
// @name         JavTool - MaiJZ
// @namespace    https://github.com/maijz128
// @version      26.08.19
// @description  描述
// @author       MaiJZ
// @match        *://www.jav321.com/video/*
// @match        *://*.javdb.com/*
// @match        *://*.javdb368.com/*
// @match        *://*.javlibrary.com/*
// @match        *://*.javbus.com/*
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// ==/UserScript==

const VOLUME = 0.3;
const id = "vjs_sample_player_html5_api";

(function () {
    setTimeout(Main, 10);
})();



function Main() {
    if (matchURL('jav321.com')) {
        jav321_lowerVolume();
        jav321_setPlayerStyle();
    }

    if (Mjztool.matchUrlList(['javdb.com', 'javdb368.com'])) {
        if (matchURL('javdb.com')) {
            setTimeout(JavDB, 1000);
        }else {
            var host = window.location.host;
            window.location.href = location.href.replace(host, 'javdb.com');
        }
    }

    if (matchURL('javlibrary.com')) {
        setTimeout(JavLibrary, 1000);
    }

    if (matchURL('javbus.com')) {
        setTimeout(JavBus, 1000);
    }

}

function jav321_lowerVolume() {
    // document.getElementById(id).volume = volume;
    var videos = document.querySelectorAll("video");
    for (let index = 0; index < videos.length; index++) {
        const element = videos[index];
        element.volume = VOLUME;
    }
}


function jav321_setPlayerStyle() {
    // var styleContent = "#player_3x2_close { font-size: 15em; } ";
    // addStyle(styleContent);

    var player_iframe = document.querySelector("iframe");
    if (player_iframe) {
        // player_iframe.setAttribute("width", "800");
        // player_iframe.setAttribute("height", "600");
        player_iframe.setAttribute("scrolling", "no");        
        player_iframe.setAttribute("id", "player_iframe");
        var styleContent = "#player_iframe { width: 1000px; height: 650px; position: relative; z-index: 99;}";
        addStyle(styleContent);
    }
}

function JavDB() {
    if (matchURL('/v/')) {
        var panel = document.querySelector('div.video-detail  div.video-meta-panel  div.panel-block.first-block');

        // Add Button jump nyaa
        {
            var avid = '';
            avid = document.querySelector('div.video-detail  div.video-meta-panel  div.panel-block.first-block  span').innerText;
            var hrefNyaa = 'https://sukebei.nyaa.si/?f=0&c=0_0&q=' + avid;
            var hrefJavBus = 'https://www.javbus.com/' + avid;

            var btnNyaa = document.createElement('a');
            btnNyaa.setAttribute('class', 'button');
            btnNyaa.setAttribute('href', hrefNyaa);
            btnNyaa.innerText = 'Nyaa';
            panel.appendChild(btnNyaa);

            var btnJavBus = document.createElement('a');
            btnJavBus.setAttribute('class', 'button');
            btnJavBus.setAttribute('href', hrefJavBus);
            btnJavBus.innerText = 'JavBus';
            panel.appendChild(btnJavBus);
        }

    }

    if (matchURL('/actors/')) {
        // 1. 获取所有 class 为 avatar 的 span 元素
        const avatarSpans = document.querySelectorAll('span.avatar');

        // 2. 循环遍历每一个 span 并替换成 img
        avatarSpans.forEach(span => {
            // 从 style 中提取 background-image 的图片 URL
            const style = span.style.backgroundImage;
            // 正则提取 url 中的真实链接（去掉括号和引号）
            const imgUrl = style.replace(/^url\(["']?/, '').replace(/["']?\)$/, '');

            if (imgUrl) {
                // 创建 img 标签
                const img = document.createElement('img');
                img.src = imgUrl;
                // 保留原有的 class 名
                img.className = 'avatar';
                // 可选：给图片添加 alt 属性（规范）
                img.alt = '头像';

                // 用 img 替换原来的 span
                span.parentNode.replaceChild(img, span);
            }
        });
    }
}

function JavLibrary() {
    if (matchURL('/?v=')) {
        var panel = document.querySelector('#video_jacket_info #video_info');

        // Add Button for download
        {

            var btn= document.createElement('button');
            btn.setAttribute('class', 'button');
            // btn.setAttribute('href', '#');
            btn.innerText = 'Download Metadata';
            btn.addEventListener('click', function(){
                var avid = document.querySelector('#avid > a').innerText;
                var avCoverUrl = document.querySelector('#video_jacket_img').src;
                Mjztool.GM_downloadImg(avCoverUrl, avid + '.jpg');

                var link = window.location.href;
                var linkName = link.split('=')[1] + '.video.javlibrary';
                downloadText(linkName, link);
            });

            panel.appendChild(btn);
        }

    }
}

function JavBus() {
    var css = '';

    css += '.container h3 {margin-top: 60px;}';

    Mjztool.addStyle(css);

    let btnToDownload = function() {
        const avid = window.location.pathname.split('/')[1];
        const link = window.location.href;
        const linkName = avid + '.javbus';
        downloadText(linkName, link);

        var avCoverUrl = document.querySelector('.bigImage > img').src;
        downloadImage(avCoverUrl, avid + '.jpg');

        document.querySelectorAll('#video_info span a').forEach((item) => {
            if (item.innerText == 'javdb评:') {
                const javDBUrl = item.href;
                let javDbFileName = javDBUrl.replace('https://javdb.com/v/', 'v.');
                javDbFileName += '.javdb';
                downloadText(javDbFileName, javDBUrl);
            }
        });

        
    };

    let btnToDownloadSample = function() {
        // 樣品圖像
        document.querySelectorAll('#sample-waterfall a.sample-box').forEach((item, index) => {
            var aHref = item.href;
            if (aHref.indexOf('.jpg') > 0) {
                let fileName = aHref.split('/')[aHref.split('/').length - 1];
                // console.log(fileName);
                // console.log(aHref);
                setTimeout(async function(){
                    await downloadImageRequest(aHref, fileName);
                }, (index +1) * 500);
            }
        });
    };

    let btnToSearchEYNY = function() {
        const avid = window.location.pathname.split('/')[1];
        const url = 'https://www.google.com.hk/search?q=' + avid + '+eyny';
        window.open(url, '_blank');
    };


    var inter = setInterval(function(){

        var panel = document.querySelector('#video_info');
        panel = panel || document.querySelector('.container .movie .info p:nth-child(1)');
        if (panel) {
            clearInterval(inter);
        }else {
            return;
        }


        var btnSearchEYNY = document.createElement('button');
        btnSearchEYNY.setAttribute('class', 'button');
        // btn.setAttribute('href', '#');
        btnSearchEYNY.innerText = 'Search EYNY';
        btnSearchEYNY.addEventListener('click', function(){
            btnToSearchEYNY();
        });
        panel.appendChild(btnSearchEYNY);
        

        // Add Button for download
        console.log('Add Button for download');
    
        var btn= document.createElement('button');
        btn.setAttribute('class', 'button');
        // btn.setAttribute('href', '#');
        btn.innerText = 'Download Metadata';
        btn.addEventListener('click', function(){
            btnToDownload();
        });
        panel.appendChild(btn);

        var btnSample= document.createElement('button');
        btnSample.setAttribute('class', 'button');
        // btn.setAttribute('href', '#');
        btnSample.innerText = 'Download Sample';
        btnSample.addEventListener('click', function(){
            btnToDownloadSample();
        });
        panel.appendChild(btnSample);


    }, 500);


}


/*******************************************************************************/




function open_in_new_tab(selector){
    // $('a').attr('target', '_blank');
    $(selector).attr('target', '_blank');
}


function addStyle(styleContent) {
    var elStyle = document.createElement("style");
    elStyle.innerHTML = styleContent;
    document.head.appendChild(elStyle);
}


function getQueryParams(){  // 当前网页查询参数。?id=xxxxx
    var urlSearchParams = new URLSearchParams(window.location.search);
    var params = Object.fromEntries(urlSearchParams.entries());
    return params;
}


function downloadText(filename, text) {
    var element = document.createElement('a');
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(text));
    element.setAttribute('download', filename);
  
    element.style.display = 'none';
    document.body.appendChild(element);
  
    element.click();
  
    document.body.removeChild(element);
}


// await downloadImage(imgs[i],`img_${i+1}.jpg`);
async function downloadImageRequest(url,filename){
    return new Promise(resolve=>{
        GM_xmlhttpRequest({
            method:"GET",
            responseType:"blob",
            url:url,
            onload:(res)=>{
                const blob = res.response;
                const objUrl = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = objUrl;
                a.download = filename;
                a.click();
                URL.revokeObjectURL(objUrl);
                resolve();
            }
        })
    })
}


// 使用示例
// downloadImage('/path/to/your/image.jpg', 'my-image');
/**
 * 下载同源图片
 * @param {string} imageUrl - 图片的URL（必须是同源）
 * @param {string} fileName - 保存的文件名
 */
function downloadImage(imageUrl, fileName = 'download-image') {
    // 创建一个临时的a标签
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = fileName; // 指定下载文件名
    
    // 将a标签添加到DOM并触发点击
    document.body.appendChild(link);
    link.click();
    
    // 清理DOM
    document.body.removeChild(link);
}
  


/**
 * 图片下载
 * @param {*} pic_url  图片链接
 * @param {*} filename  文件名
 */
 function downloadImg(pic_url, filename) {
    var x = new XMLHttpRequest();
    x.open("GET", pic_url, true);
    x.responseType = 'blob';
    x.onload = function (e) {
        var url = window.URL.createObjectURL(x.response);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
    };
    x.send();
}


function forceDownload(url, fileName){
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.responseType = "blob";
    xhr.onload = function(){
        var urlCreator = window.URL || window.webkitURL;
        var imageUrl = urlCreator.createObjectURL(this.response);
        var tag = document.createElement('a');
        tag.href = imageUrl;
        tag.download = fileName;
        document.body.appendChild(tag);
        tag.click();
        document.body.removeChild(tag);
    };
    xhr.send();
}

function getCookie(name) {
    var nameEQ = name + "=";
    var ca = document.cookie.split(';');
    for(var i=0;i < ca.length;i++) {
      var c = ca[i];
      while (c.charAt(0)==' ') c = c.substring(1,c.length);
      if (c.indexOf(nameEQ) == 0) return c.substring(nameEQ.length,c.length);
    }
    return null;
}

function setCookie(c_name, value, expiredays) {
    var exdate = new Date();
    exdate.setDate(exdate.getDate()+expiredays);
    document.cookie = c_name + "=" + escape(value) + ((expiredays==null) ?
        "" :
        ";expires="+exdate.toUTCString() + ";path=/");
}

function deleteCookie( name ) {
    document.cookie = name + '=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT;';
}


// Usage: fireKeyEvent(input元素, 'keydown', 13);  
// http://blog.csdn.net/lovelyelfpop/article/details/52471878
function fireKeyEvent(el, evtType, keyCode) {
    var doc = el.ownerDocument;
    var win = doc.defaultView || doc.parentWindow,
        evtObj;
    if (doc.createEvent) {
        if (win.KeyEvent) {
            evtObj = doc.createEvent('KeyEvents');
            evtObj.initKeyEvent( evtType, true, true, win, false, false, false, false, keyCode, 0 );
        }
        else {
            evtObj = doc.createEvent('UIEvents');
            Object.defineProperty(evtObj, 'keyCode', {
                get : function () { return this.keyCodeVal; }
            });
            Object.defineProperty(evtObj, 'which', {
                get : function () { return this.keyCodeVal; }
            });
            evtObj.initUIEvent( evtType, true, true, win, 1 );
            evtObj.keyCodeVal = keyCode;
            if (evtObj.keyCode !== keyCode) {
                console.log("keyCode " + evtObj.keyCode + " 和 (" + evtObj.which + ") 不匹配");
            }
        }
        el.dispatchEvent(evtObj);
    }
    else if (doc.createEventObject) {
        evtObj = doc.createEventObject();
        evtObj.keyCode = keyCode;
        el.fireEvent('on' + evtType, evtObj);
    }
}
function eventFire(el, eType){
    if (el.fireEvent) {
      el.fireEvent('on' + eType);
    } else {
      var evObj = document.createEvent('Events');
      evObj.initEvent(eType, true, false);
      el.dispatchEvent(evObj);
    }
}

function matchURL(url) {
    var URL = window.location.href;
    return URL.indexOf(url) > -1;
}

// toolkit
function Mjztool(){}
Mjztool.bytesToSize = function(bytes) {
    if (bytes === 0) return '0 B';
    var k = 1024;
    var sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    var i = Math.floor(Math.log(bytes) / Math.log(k));
    return (bytes / Math.pow(k, i)).toPrecision(3) + ' ' + sizes[i];
    //toPrecision(3) 后面保留一位小数，如1.0GB                                                                                                                  //return (bytes / Math.pow(k, i)).toPrecision(3) + ' ' + sizes[i];  
};
Mjztool.matchURL = function(url) {
    const URL = window.location.href;
    return URL.indexOf(url) > -1;
};
Mjztool.matchUrlList = function(list) {
    var URL = window.location.href;
    for (var index = 0; index < list.length; index++) {
        var url = list[index];
        if (URL.indexOf(url) > -1) {
            return true;
        }
    }
    return false;
};
Mjztool.matchURLAbsolute = function(url) {
    const href = window.location.href;
    const len = href.length;
    return href.indexOf(url) > -1 && url.length == len;
};
Mjztool.addStyle = function(styleContent) {
    var elStyle = document.createElement("style");
    elStyle.innerHTML = styleContent;
    document.head.appendChild(elStyle);
};
Mjztool.addFunction = function(func, name) {
    name = name || func.name;
    document[name] = func;
};
Mjztool.GM_setClipboard = function(content) {
	// @grant        GM_setClipboard
    GM_setClipboard(content);
};
Mjztool.GM_downloadImg = function(pic_url, filename) {
	// @grant        GM_xmlhttpRequest
    GM_xmlhttpRequest ( {
        method:         'GET',
        url:            pic_url,
        responseType:   'blob',
        onload:         function (resp) {
            var blob = resp.response;
            var link = document.createElement("a");
            link.download = filename;
            link.href = window.URL.createObjectURL(blob); 
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            delete link;
        }
    } );
};
Mjztool.appendScriptLink = function(src) {
    var f = document.createElement('script');
    f.src = src;
    document.body.appendChild(f);
};
Mjztool.appendStyleLink = function(src) {
    var elStyle = document.createElement("link");
    elStyle.rel="stylesheet";
    elStyle.type="text/css";
    elStyle.href = src;
    document.head.appendChild(elStyle);
};
Mjztool.randomSelect = function(list) {
    var rStart = 0;
    var rEnd = list.length;
    var randomIndex = Math.floor(Math.random() * rEnd + rStart);
    return list[randomIndex];
};
Mjztool.filterList = function(list, filter, constructor){
    if(!(list instanceof Array)) console.error('param "list" is not Array');
    if(typeof(filter) !== 'function') console.error('param "filter" is not Function');

    var result = [];
    for (var index = 0; index < list.length; index++) {
        var element = list[index];
        if (filter(element, index)) {
            if(typeof(constructor) === 'function'){
                result.push(constructor(element, index));
            }else{
                result.push(element);
            }
        }
    }
    return result;
};
Mjztool.printIt = function (printThis) {
	var win = window.open();
	win.document.open();
	win.document.write('<html><body style="white-space: pre;">');
	win.document.write(printThis);
	win.document.write('</body></html>');
	win.document.close();
	win.print();
	win.close();
};

