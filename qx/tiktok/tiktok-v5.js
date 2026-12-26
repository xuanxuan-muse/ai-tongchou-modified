// TikTok 去水印 圈X脚本 v5 tiktok-v5（萱萱）
// v5: 覆盖全部 aweme 接口+更多域名；非JSON也做字符串替换；10分钟一次执行通知排查是否生效
// 借鉴 Tartarus2014/Script Tiktok.js 与 ClearMark 的字段处理，自己重写：
// 1) download_addr / download_suffix_logo_addr 换成无水印地址
//    优先 download_no_watermark_addr，其次最高码率 bit_rate.play_addr，再 play_addr
// 2) aweme_acl 下载转码标记改无水印（transcode=3），删 misc_download_addrs
// 3) 解锁下载：prevent_download / video_control / download_status 等
// 4) 全文 playwm -> play，watermark=1 -> watermark=0
let body = $response.body;
try {
  const now = Date.now();
  const last = Number($persistentStore.read('tiktok-v5-last') || 0);
  if (now - last > 600000) {
    $persistentStore.write(String(now), 'tiktok-v5-last');
    $notify('TikTok去水印', '脚本已执行', $request.url.slice(0, 80));
  }
} catch (e) {}
// v5 规则放宽到全域名，无关响应直接放行，避免误改二进制/大响应
if (typeof body !== 'string' || !/(aweme|playwm|watermark|download_addr|play_addr)/.test(body)) {
  $done({});
} else {
try {
  const obj = JSON.parse(body);

  const cleanUrl = (u) =>
    typeof u === 'string'
      ? u.replace(/playwm/g, 'play').replace(/([?&])watermark=1/g, '$1watermark=0')
      : u;

  const cleanAddr = (a) => {
    if (!a || typeof a !== 'object') return a;
    const copy = JSON.parse(JSON.stringify(a));
    if (Array.isArray(copy.url_list)) copy.url_list = copy.url_list.map(cleanUrl);
    return copy;
  };

  const bestAddr = (v) => {
    if (v.download_no_watermark_addr && v.download_no_watermark_addr.url_list) {
      return cleanAddr(v.download_no_watermark_addr);
    }
    if (Array.isArray(v.bit_rate) && v.bit_rate.length) {
      const sorted = [...v.bit_rate]
        .filter((b) => b && b.play_addr && b.play_addr.url_list)
        .sort((a, b) => (b.bit_rate || 0) - (a.bit_rate || 0));
      if (sorted.length) return cleanAddr(sorted[0].play_addr);
    }
    if (v.play_addr) return cleanAddr(v.play_addr);
    if (v.play_addr_h264) return cleanAddr(v.play_addr_h264);
    return null;
  };

  const fixAcl = (acl) => {
    if (!acl || typeof acl !== 'object') return;
    for (const key of ['download_general', 'download_mask_panel', 'share_general']) {
      const g = acl[key];
      if (g && typeof g === 'object') {
        delete g.extra;
        g.code = 0;
        g.mute = false;
        g.show_type = 2;
        g.transcode = 3;
      }
    }
  };

  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) {
      for (let i = 0; i < o.length; i++) {
        if (typeof o[i] === 'string') o[i] = cleanUrl(o[i]);
        else walk(o[i]);
      }
      return;
    }

    // aweme 本体
    if (o.video && typeof o.video === 'object') {
      const v = o.video;
      const best = bestAddr(v);
      if (best) {
        v.download_addr = best;
        v.download_no_watermark_addr = best;
        v.download_suffix_logo_addr = best;
      }
      delete v.misc_download_addrs;
      if ('has_watermark' in v) v.has_watermark = typeof v.has_watermark === 'boolean' ? false : 0;
      o.prevent_download = false;
      if (o.video_control && typeof o.video_control === 'object') {
        o.video_control.allow_download = true;
        o.video_control.prevent_download_type = 0;
      }
      if (o.status && typeof o.status === 'object') o.status.reviewed = 1;
      fixAcl(o.aweme_acl);
    }

    for (const k of Object.keys(o)) {
      const val = o[k];
      if (typeof val === 'string') {
        o[k] = cleanUrl(val);
      } else if (k === 'has_watermark') {
        o[k] = typeof val === 'boolean' ? false : 0;
      } else if (k === 'watermark' && typeof val === 'number') {
        o[k] = 0;
      } else if (k === 'prevent_download' || k === 'forbid_save' || k === 'disable_download') {
        o[k] = false;
      } else if (k === 'allow_download' || k === 'can_download') {
        o[k] = true;
      } else if (k === 'download_status' && typeof val === 'number') {
        o[k] = 0;
      } else if (k === 'download_mask' && typeof val === 'number') {
        o[k] = 0;
      } else {
        walk(val);
      }
    }
  };

  walk(obj);
  body = JSON.stringify(obj);
} catch (e) {
  if (typeof body === 'string') body = body.replace(/playwm/g, 'play').replace(/watermark=1/g, 'watermark=0');
}
$done({ body });
}
