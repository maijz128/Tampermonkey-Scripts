// ==UserScript==
// @name         MJZ 18+漫画
// @namespace    https://github.com/maijz128
// @version      26.09.15
// @description  描述
// @author       MaiJZ
// @match        *://*.18comic.org/*
// @match        *://*.18comic.vip/*
// @match        *://*.wnacg.org/*
// @match        *://*.wnacg.com/*
// @require      https://cdn.bootcdn.net/ajax/libs/jquery/1.6.4/jquery.min.js
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_cookie
// @grant        GM.cookie 
// @grant        GM_setClipboard
// @grant        unsafeWindow
// @grant        window.close
// @grant        window.focus
// ==/UserScript==


(function () {
    setTimeout(function(){
        main();
    },10);
})();

function main(){
    if (Mjztool.matchURL("18comic")) {
        comic18();   
    }

    if (Mjztool.matchUrlList(["wnacg", "wnacg.com"])) {
        WNAcg();   
    }


}


function comic18() {
    Mjztool.addStyle("#Comic_Top_Nav,.top-nav { opacity: 0; } #Comic_Top_Nav:hover,.top-nav:hover { opacity: 1; }");
    Mjztool.addStyle(".menu-bolock { opacity: 0 !important; } .menu-bolock:hover { opacity: 1 !important; }");
}


function WNAcg() {
    var css = '';
    css += '';
    css += '';
    // 页数，大字体
    css += ".uwconn > label { font-size: x-large; } ";
    // 浏览页面缩放80%
    // <!-- 宽度大于 1200px 的屏幕使用该样式 -->
    css += '@media screen and (min-width: 1200px) { \n';
    css += '#v-container { width: 80%; margin: auto; overflow: hidden;}';
    css += '#v-container img { width: 100% !important; }';
    css += '\n }';
    // 页数，上传日期
    css += '.grid .info .info_col { color: darkblue !important;}';
    // 汉化标签，高亮显示
    css += '.grid .pic_box.cate-1::before { color: chartreuse !important;} ';
    css += '.grid .pic_box.cate-9::before { color: chartreuse !important;} ';
    css += '.grid .pic_box.cate-10::before { color: chartreuse !important;} ';
    css += '.grid .pic_box.cate-20::before { color: chartreuse !important;} ';

    // 浏览，鼠标指针隐藏
    css += '#viewport #content #v-container img { cursor: none !important;} ';

    // 广告
    css += '#bread .dlh{ display: none !important;}';


    if (Mjztool.isMatchUrl(".html")) {
        
    }
    if (Mjztool.matchURL(".html")) {
        var a = $("#bodywrap .asTB .asTBcell.uwconn");
        var b = $("#bodywrap .asTB .asTBcell.uwthumb");
        exchange_element(a,b); // 交换元素位置
    }


    Mjztool.addStyle(css);

}


function exchange_element(a,b) {

    if(undefined == $(a).html()){
        return;
    }
    if(undefined == $(b).html()){
        return;
    }
    var $div1 = $(a);
    var $div3 = $(b);
    var $temobj1 = $("<div></div>");
    var $temobj2 = $("<div></div>");

    $temobj1.insertBefore($div1);
    $temobj2.insertBefore($div3);

    $div1.insertAfter($temobj2);
    $div3.insertAfter($temobj1);

    $temobj1.remove();
    $temobj2.remove();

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

// toolkit
function Mjztool(){}
Mjztool.bytesToSize = function(bytes) {
    if (bytes === 0) return '0 B';
    var k = 1024;
    sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    i = Math.floor(Math.log(bytes) / Math.log(k));
    return (bytes / Math.pow(k, i)).toPrecision(3) + ' ' + sizes[i];
    //toPrecision(3) 后面保留一位小数，如1.0GB                                                                                                                  //return (bytes / Math.pow(k, i)).toPrecision(3) + ' ' + sizes[i];  
};
Mjztool.isMatchUrl = function(url) {
    const URL = window.location.href;
    return URL.indexOf(url) > -1;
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
