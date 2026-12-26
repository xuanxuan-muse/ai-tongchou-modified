// TikTok 去水印 圈X脚本（萱萱）
// 原理：playwm -> play，download_addr 换成无水印 play_addr，解锁下载
let body = $response.body;
try {
  let obj = JSON.parse(body);
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (o.video && typeof o.video === 'object') {
      const v = o.video;
      if (v.play_addr && v.download_addr) v.download_addr = v.play_addr;
      if (v.play_addr_h264 && v.download_addr) v.download_addr = v.play_addr_h264;
      delete v.download_suffix_logo_addr;
      delete v.dynamic_cover;
    }
    for (const k in o) {
      const val = o[k];
      if (typeof val === 'string') {
        if (val.includes('playwm')) o[k] = val.replace(/playwm/g, 'play');
        if (val.includes('watermark=1')) o[k] = val.replace(/watermark=1/g, 'watermark=0');
      } else if (k === 'has_watermark' || k === 'watermark') {
        o[k] = 0;
      } else if (k === 'download' || k === 'allow_download' || k === 'downloadable') {
        o[k] = 1;
      } else {
        walk(val);
      }
    }
  };
  walk(obj);
  body = JSON.stringify(obj);
} catch (e) {}
$done({ body });
