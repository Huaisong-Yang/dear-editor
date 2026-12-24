// Prefill query fields and read visible results after manual verification.
(() => {
  'use strict';
  if (window.__acceptMeHelper) return;
  window.__acceptMeHelper = true;
  const STORE = 'acceptme.pending-query.v4', TTL = 20 * 60 * 1000;
  let pending = null, observer = null, timer = null, completed = false;
  let resultObserver, resultTimer, noticeKey = '';
  function valid(p) {
    return p && ['manuscriptNumber', 'lastName', 'firstName'].every(k =>
      typeof p[k] === 'string' && p[k].trim() && p[k].length <= 200);
  }
  function capture() {
    if (!location.hash.startsWith('#gaoji=')) return false;
    try {
      const p = JSON.parse(decodeURIComponent(location.hash.slice(7)));
      if (!valid(p)) return false;
      pending = { ...p, capturedAt: Date.now() };
      noticeKey = '';
      try { sessionStorage.setItem(STORE, JSON.stringify(pending)); } catch {}
      completed = false;
      return true;
    } catch { return false; }
  }
  if (!capture()) {
    try {
      const p = JSON.parse(sessionStorage.getItem(STORE));
      if (valid(p) && Date.now() - p.capturedAt < TTL) {
        pending = p;
        completed = p.filled === true;
      }
    } catch {}
  }
  function notice(text, success) {
    document.getElementById('acceptme-notice')?.remove();
    const note = document.createElement('div');
    note.id = 'acceptme-notice';
    note.setAttribute('role', 'status');
    note.textContent = text;
    note.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:' + (success ? '#276956' : '#936528') + ';color:white;padding:14px 20px;border-radius:9px;font:14px/1.7 sans-serif;max-width:90vw;box-shadow:0 3px 20px #0002;cursor:pointer';
    note.title = 'Click to dismiss';
    note.onclick = () => note.remove();
    document.body.append(note);
    return note;
  }
  const words = (zh,en,ja) => pending?.lang === 'en' ? en : pending?.lang === 'ja' ? ja : zh;
  function message(success) {
    notice(success
      ? words('投个好稿：编号与姓名已填入。请核对资料，自行确认条款、提交查询并完成验证码。',
        'Dear Editor: Fields filled. Check the details and handle consent, submission and verification yourself.',
        'まだ査読中：番号と氏名を入力しました。確認・規約同意・送信・認証は手動で行ってください。')
      : words('投个好稿：未找到完整表单。可手动查询。',
        'Dear Editor: Form not found. You can still query manually.',
        'まだ査読中：フォームが見つかりません。手動で照会できます。'), success);
  }
  const norm = s => typeof s === 'string' ? s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
  const manuscript = s => norm(s).replace(/r\d+$/, '');
  const edition = s => norm(s).match(/r\d+$/)?.[0];
  const STATES = new Map([
    ['under review','ur'],['同行评审中','ur'],['同行评审进行中','ur'],['审稿中','ur'],
    ['with editor','we'],['编辑处理中','we'],['编辑审稿','we'],['編輯審稿','we'],['編輯處理中','we'],
    ['required reviews complete','rrc'],['required reviews completed','rrc'],['required reiews complete','rrc'],
    ['所需评审已完成','rrc'],['所需評審已完成','rrc'],
    ['complete','complete'],['completed','complete'],['已完成','complete'],
    ['major revision','major'],['minor revision','minor'],['大修','major'],['小修','minor'],
    ['revision required','revision'],['revise','revision'],['待返修','revision'],
    ['accepted','accept'],['已录用','accept'],['rejected','reject'],['已拒稿','reject'],['withdrawn','withdraw'],['已撤稿','withdraw'],
  ]);
  const labels = {
    number: /^(manuscript number|稿件编号|稿件号)\s*[:：]?\s*/i,
    status: /^(当前进度|當前進度|稿件状态|稿件狀態|current status|current progress|manuscript status)\s*[:：]?\s*/i,
    completed: /^(评审完成|評審完成|reviews completed|completed reviews)\s*[:：]?\s*/i,
    agreed: /^(接受评审邀请|接受評審邀請|review invitations accepted|invitations accepted|agreed to review)\s*[:：]?\s*/i,
    invited: /^(发出评审邀请|發出評審邀請|review invitations sent|invitations sent|reviewers invited)\s*\*?\s*[:：]?\s*/i,
  };
  const ARROW_SEP = '(?:[-‐‑–—−]+>?|=>|[→➔➜➝➞➡⟶⇒⟹↦▶▸›»>\\uE000-\\uF8FF])';
  const COUNT_RE = new RegExp('^(?:(\\d+)\\s*' + ARROW_SEP + '\\s*|(\\d+)\\s+)?(\\d+)(?:\\s*(?:\\(\\s*\\+\\d+\\s*\\)|\\+\\d+|新|更新|new|updated))?$', 'i');
  const COUNT_PART_RE = new RegExp('^(?:' + ARROW_SEP + '|\\d+|' + ARROW_SEP + '\\s*\\d+|\\d+\\s*' + ARROW_SEP + '|\\(\\s*\\+\\d+\\s*\\)|\\+\\d+|新|更新|new|updated)$', 'i');
  const COUNT_TRAIL_ARROW_RE = new RegExp('^' + ARROW_SEP + '(?:\\s*\\d+)?$');
  const STATUS_SPLIT_RE = new RegExp('\\s*' + ARROW_SEP + '\\s*');
  function parseCount(text) {
    const match = COUNT_RE.exec(text);
    if (!match) return undefined;
    const value = Number(match[3]);
    if (!Number.isSafeInteger(value)) return undefined;
    const rawFrom = match[1] ?? match[2];
    const from = rawFrom !== undefined ? Number(rawFrom) : undefined;
    return { value, from: Number.isSafeInteger(from) ? from : undefined };
  }
  function parseStatus(text) {
    const direct = STATES.get(text);
    if (direct !== undefined) return direct;
    const parts = text.split(STATUS_SPLIT_RE).filter(Boolean);
    if (parts.length === 2 && STATES.has(parts[0]) && STATES.has(parts[1])) {
      return STATES.get(parts[1]);
    }
    return undefined;
  }
  function isVisible(el) {
    return Boolean(el?.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  }
  function isArrowIcon(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    if (node.matches('svg,img')) return true;
    if (node.tagName === 'I') return true;
    const before = getComputedStyle(node, '::before').content;
    return Boolean(!node.textContent.trim() && before && before !== 'none' && before !== 'normal');
  }
  function readText(el) {
    const parts = [];
    function collect(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        parts.push(node.textContent);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.matches('#acceptme-notice,[hidden]') || !isVisible(node)) return;
      if (node !== el && (node.getAttribute('aria-hidden') === 'true' || node.matches('br,hr,svg,img'))) {
        parts.push(' ');
        return;
      }
      const style = getComputedStyle(node);
      const before = getComputedStyle(node, '::before').content;
      const after = getComputedStyle(node, '::after').content;
      const hasBefore = before && before !== 'none' && before !== 'normal';
      const hasAfter = after && after !== 'none' && after !== 'normal';
      const isBlock = /^(block|inline-block|flex|inline-flex|grid|inline-grid|table|table-row|table-cell|list-item|flow-root)$/.test(style.display);
      const isMarked = node.matches('del,s,ins,mark') || style.textDecorationLine.includes('line-through');
      const isIcon = node.tagName === 'I';
      const emptyEl = !node.textContent.trim();
      if (hasBefore || isBlock || isMarked || isIcon || emptyEl) parts.push(' ');
      if (!emptyEl) {
        for (const child of node.childNodes) collect(child);
      }
      if (hasAfter || isBlock || isMarked || isIcon || emptyEl) parts.push(' ');
    }
    collect(el);
    return norm(parts.join(''));
  }
  function nextSiblingHasArrow(node) {
    for (let next = node.nextSibling; next; next = next.nextSibling) {
      if (next.nodeType === Node.ELEMENT_NODE) {
        if (next.matches('#acceptme-notice,[hidden]') || !isVisible(next)) continue;
        if (next.matches('br,hr,dt,th,tr,li,h1,h2,h3,h4,h5,h6,[role="heading"]')) return false;
        if (isArrowIcon(next)) return true;
        const text = readText(next);
        if (!text) continue;
        return COUNT_TRAIL_ARROW_RE.test(text);
      }
      if (next.nodeType === Node.TEXT_NODE) {
        const text = norm(next.textContent);
        if (!text) continue;
        return COUNT_TRAIL_ARROW_RE.test(text);
      }
    }
    return false;
  }
  function readSiblingValue(el, isCount, initialValue = '') {
    if (!isCount) {
      const sibling = el.nextElementSibling;
      if (isVisible(sibling)) return readText(sibling);
      if (el.nextSibling?.nodeType === Node.TEXT_NODE) return norm(el.nextSibling.textContent);
      return '';
    }
    const parts = initialValue ? [initialValue] : [];
    let numbers = initialValue ? 1 : 0;
    let sawArrow = false;
    for (let sib = el.nextSibling; sib; sib = sib.nextSibling) {
      if (sib.nodeType === Node.ELEMENT_NODE) {
        if (sib.matches('#acceptme-notice,[hidden]') || !isVisible(sib)) continue;
        if (sib.matches('br,hr,dt,th,tr,li,h1,h2,h3,h4,h5,h6,[role="heading"]')) break;
        if (sib.getAttribute('aria-hidden') === 'true' || sib.matches('svg,img')) {
          sawArrow = true;
          continue;
        }
        if (isArrowIcon(sib)) {
          sawArrow = true;
          const iconText = readText(sib);
          if (!iconText) continue;
        }
      } else if (sib.nodeType !== Node.TEXT_NODE) {
        continue;
      }
      const text = sib.nodeType === Node.TEXT_NODE ? norm(sib.textContent) : readText(sib);
      if (!text) continue;
      if (Object.values(labels).some(re => re.test(text))) break;
      if (initialValue && !sawArrow) {
        if (!COUNT_TRAIL_ARROW_RE.test(text)) break;
        sawArrow = true;
      } else if (parts.length && !COUNT_PART_RE.test(text)) {
        break;
      } else if (COUNT_TRAIL_ARROW_RE.test(text)) {
        sawArrow = true;
      }
      parts.push(text);
      numbers += (text.match(/\d+/g) || []).length;
      if (numbers >= 2) break;
      if (el.matches('dt,th,td') && !sawArrow && !nextSiblingHasArrow(sib)) break;
    }
    if (initialValue) return sawArrow && numbers >= 2 ? norm(parts.join(' ')) : '';
    return norm(parts.join(' '));
  }
  function hasVisibleLabel(pattern) {
    if (!document.body) return false;
    const nodes = document.body.querySelectorAll('main,section,article,dl,dt,dd,li,div,span,p,label,b,strong,td,th,h1,h2,h3,h4,h5,h6,[role="heading"]');
    for (const el of nodes) {
      if (el.closest('#acceptme-notice,[hidden],[aria-hidden="true"]') || !isVisible(el)) continue;
      const rawText = norm(el.innerText ?? el.textContent);
      if (rawText.length > 120 || !pattern.test(rawText)) continue;
      const text = readText(el);
      if (text.length <= 120 && pattern.test(text)) return true;
    }
    return false;
  }
  function readResult(p) {
    const headingSelector = 'h1,h2,h3,h4,h5,h6,[role="heading"]';
    const nodes = [...document.body.querySelectorAll('main,section,article,dl,dt,dd,li,div,span,p,label,b,strong,td,th,'+headingSelector)].filter(el =>
      !el.closest('#acceptme-notice,[hidden],[aria-hidden="true"]') && isVisible(el));
    function labelled(pattern, parse) {
      const isCount = parse === parseCount;
      const matches = [];
      for (const el of nodes) {
        const rawText = norm(el.innerText ?? el.textContent);
        if (rawText.length > 120 || !pattern.test(rawText)) continue;
        const text = readText(el);
        if (text.length > 120 || !pattern.test(text)) continue;
        const tail = text.replace(pattern, '');
        let value = tail || readSiblingValue(el, isCount);
        if (isCount && /^\d+$/.test(tail)) {
          value = readSiblingValue(el, true, tail) || tail;
        }
        const parsed = parse(value);
        if (parsed !== undefined) {
          matches.push(isCount ? { el, ...parsed } : { el, value: parsed });
        }
      }
      const filtered = isCount
        ? matches.filter(m => !(m.from === undefined && matches.some(parent =>
            parent.el !== m.el && parent.el.contains(m.el) && parent.from === m.value)))
        : matches;
      const values = new Set(filtered.map(m => m.value));
      return values.size === 1 ? values.values().next().value : undefined;
    }
    const number = labelled(labels.number, value => /^[a-z0-9][a-z0-9-]{2,99}$/.test(value) ? value : undefined);
    let status = labelled(labels.status, parseStatus);
    if (number && status === undefined) {
      const headings = new Set(nodes.filter(el => el.matches(headingSelector)).map(el => STATES.get(norm(el.innerText ?? el.textContent)))
        .filter(s => ['we','rrc','complete'].includes(s)));
      if (headings.size === 1) status = headings.values().next().value;
    }
    if (!number) return status !== undefined ? { error:'identity' } : null;
    const expected = edition(p.number), actual = edition(number);
    if (manuscript(number) !== manuscript(p.number) || expected && actual && expected !== actual) return { error:'identity' };
    if (status === undefined) return { error:'read' };
    const fields = ['ur', 'rrc'].includes(status) ? Object.fromEntries(['completed','agreed','invited'].map(k => [k,labelled(labels[k],parseCount)])) : {};
    return { number, status, ...fields };
  }
  function returnAddress(p) {
    if (!p || typeof p.token !== 'string' || !/^[a-z0-9-]{8,100}$/i.test(p.token)
        || !norm(p.number) || p.number.length > 200 || !p.baseline) return null;
    try {
      const url = new URL(p.back);
      if (url.username || url.password || url.search || url.hash) return null;
      if (url.origin === 'https://huaisong-yang.github.io' && url.pathname === '/dear-editor/' ||
          url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port && url.pathname === '/') return url;
    } catch {}
    return null;
  }
  function watchResult() {
    resultObserver?.disconnect();
    clearTimeout(resultTimer);
    const p = pending?.progress, back = returnAddress(p);
    if (!back || !document.body || Date.now() - pending.capturedAt >= TTL) return;
    function scan() {
      resultTimer = null;
      if (Date.now() - pending.capturedAt >= TTL) { resultObserver.disconnect(); return; }
      const result = readResult(p);
      if (!result) {
        if (noticeKey) { noticeKey = ''; document.getElementById('acceptme-notice')?.remove(); }
        return;
      }
      const key = JSON.stringify(result);
      if (noticeKey === key) return;
      noticeKey = key;
      const cannotRead = words('投个好稿：结果未能完整识别，请核对后手动更新。',
        'Dear Editor: The result could not be fully read. Check it and update manually.',
        '結果を完全には読み取れませんでした。確認して手動で更新してください。');
      if (result.error) {
        notice(result.error === 'identity'
          ? words('投个好稿：未能核对结果中的稿件号，不会回传。',
            'Dear Editor: The manuscript number could not be matched. Nothing was sent.',
            '原稿番号を確認できません。結果は送信されません。') : cannotRead, false);
        return;
      }
      const keys = ['ur', 'rrc'].includes(result.status) ? ['status','invited','agreed','completed'] : ['status'];
      const alreadyDecided = result.status === 'complete' && ['accept','reject','withdraw'].includes(p.baseline.status);
      if (alreadyDecided || !keys.some(k => result[k] !== undefined && p.baseline[k] !== result[k])) {
        const complete = result.status === 'ur'
          ? keys.every(k => result[k] !== undefined)
          : result.status === 'rrc'
            ? ['completed','agreed','invited'].every(k => result[k] !== undefined || !hasVisibleLabel(labels[k]))
            : keys.every(k => result[k] !== undefined);
        const unchanged = result.status === 'complete'
          ? words('查询页仍显示「已完成」，未提供具体决定。请以期刊决定信为准。',
            'The tracker shows Complete without a specific outcome. Check the journal’s decision letter.',
            '照会画面は「完了」です。詳細は雑誌の判定通知を確認してください。')
          : words('暂时没有新进展。再等等，愿好消息早日到来 🌱',
          'No new progress yet. Hang in there — here’s hoping for good news soon 🌱',
          'まだ進展はありません。もう少し待ちましょう。良い知らせが届きますように 🌱');
        notice(complete ? unchanged : cannotRead, complete);
        return;
      }
      const note = notice(words('投个好稿：有新进展。返回后可核对差异，确认前不会保存。',
        'Dear Editor: New progress found. Review the differences before saving.',
        '新しい進捗があります。差分を確認するまで保存しません。'), true);
      const link = document.createElement('button');
      link.type='button';
      link.textContent = words('确认并返回 →','Review in Dear Editor →','確認して戻る →');
      link.style.cssText = 'color:white;background:transparent;border:0;text-decoration:underline;margin-inline-start:12px;font:inherit;font-weight:bold;cursor:pointer';
      const message=document.createElement('span');
      link.onclick = async e => {
        e.stopPropagation();
        const latest = readResult(p);
        if (JSON.stringify(latest) !== key || Date.now() - pending.capturedAt >= TTL) {
          noticeKey = '';scan();return;
        }
        link.disabled=true;
        let delivery;
        try{delivery=await chrome.runtime.sendMessage({action:'deliver',kind:'progress',token:p.token,base:back.href,result:latest})}catch{}
        if(delivery?.ok){
          try {sessionStorage.removeItem(STORE)} catch {}
          message.textContent=delivery.focused===false
            ?words(' 已送回，请切到原标签页核对。',' Sent. Switch to the original tab to review.',' 送信済みです。元のタブで確認してください。')
            :words(' 已送回原标签页。',' Sent to the original tab.',' 元のタブに送信しました。');
        }else{
          link.disabled=false;
          message.textContent=delivery?.reason==='permission'
            ?words(' 请在扩展详情允许访问 Dear Editor，再重试。',' Allow access to Dear Editor in extension settings and retry.',' 拡張機能の設定でDear Editorへのアクセスを許可してください。')
            :words(' 未能送回。请刷新 Dear Editor，再从原网页发起一次查询。',' Refresh Dear Editor and start a new query from the original tab.',' Dear Editorを再読み込みし、元のタブで新しく照会してください。');
        }
      };
      note.append(link,message);
    }
    resultObserver = new MutationObserver(changes => {
      if (changes.some(c => !c.target.parentElement?.closest('#acceptme-notice') && !c.target.closest?.('#acceptme-notice')) && !resultTimer) {
        resultTimer = setTimeout(scan, 200);
      }
    });
    resultObserver.observe(document.body, { childList:true, subtree:true, characterData:true, attributes:true, attributeFilter:['class','hidden','aria-hidden','style'] });
    scan();
  }
  function stop() {
    observer?.disconnect();
    clearTimeout(timer);
  }
  function fill() {
    if (completed || !pending || !location.pathname.includes('/manuscript-query')) return false;
    const keys = ['manuscriptNumber', 'lastName', 'firstName'];
    const inputs = keys.map(k => document.getElementById(k));
    if (inputs.some(e => !e || e.tagName !== 'INPUT' || e.disabled)) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (let i = 0; i < inputs.length; i++) {
      setter.call(inputs[i], pending[keys[i]]);
      inputs[i].dispatchEvent(new Event('input', { bubbles: true }));
      inputs[i].dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (!inputs.every((el, i) => el.value === pending[keys[i]])) return false;
    completed = true;
    stop();
    pending.filled = true;
    try {
      if (returnAddress(pending.progress)) sessionStorage.setItem(STORE, JSON.stringify(pending));
      else sessionStorage.removeItem(STORE);
    } catch {}
    if (location.hash.startsWith('#gaoji=')) history.replaceState(history.state, '', location.pathname + location.search);
    message(true);
    watchResult();
    return true;
  }
  function start() {
    stop();
    if (!pending || completed) return;
    if (fill()) return;
    observer = new MutationObserver(fill);
    observer.observe(document.documentElement || document, { childList: true, subtree: true });
    timer = setTimeout(() => {
      stop();
      if (!returnAddress(pending?.progress)) try { sessionStorage.removeItem(STORE); } catch {}
      if (document.body && !completed) message(false);
    }, 30000);
  }
  // Capture before the site's SPA router can replace the URL fragment.
  start();
  window.addEventListener('hashchange', () => { if (capture()) { start(); watchResult(); } });
  document.addEventListener('DOMContentLoaded', () => { if (!completed) start(); watchResult(); }, { once: true });
})();
