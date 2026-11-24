/* Literal full-text search for reading tabs. No scientific state is consulted.
 * A match may span adjacent text nodes; each result remains one navigation item. */
(function(root) {
  'use strict';

  function ranges(text, query) {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    const haystack = text.toLowerCase(),
      result = [];
    for (let start = haystack.indexOf(needle); start >= 0; start = haystack.indexOf(needle, start + needle
        .length))
      result.push({
        start,
        end: start + needle.length
      });
    return result;
  }

  function matches(nodes, query) {
    let offset = 0;
    const spans = nodes.map(node => {
      const start = offset;
      offset += node.nodeValue.length;
      return {
        node,
        start,
        end: offset
      };
    });
    return ranges(nodes.map(n => n.nodeValue).join(''), query).map(hit => ({
      segments: spans.filter(s => s.end > hit.start && s.start < hit.end).map(s => ({
        node: s.node,
        start: Math.max(0, hit.start - s.start),
        end: Math.min(s.end, hit.end) - s.start
      }))
    }));
  }

  function attach(document) {
    const $ = id => document.getElementById(id),
      query = $('reading-query'),
      count = $('reading-count');
    const titles = {
        help: 'Help',
        experiments: 'Experiments',
        science: 'Science'
      },
      queries = {};
    let page = null,
      groups = [],
      marks = [],
      current = -1;

    function clearMarks() {
      for (const mark of marks) mark.replaceWith(document.createTextNode(mark.textContent));
      marks = [];
      groups = [];
      current = -1;
      if (page) $(page).normalize();
    }

    function describe() {
      const n = groups.length;
      count.textContent = !query.value.trim() ? 'Type to search' : n ?
        `${current>=0?current+1+' / ':''}${n} ${n===1?'match':'matches'}` : 'No matches';
      $('reading-prev').disabled = $('reading-next').disabled = !n;
    }

    function apply() {
      clearMarks();
      if (!page) {
        describe();
        return;
      }
      queries[page] = query.value;
      const walker = document.createTreeWalker($(page), 4),
        nodes = [];
      while (walker.nextNode()) {
        const node = walker.currentNode;
        // LaTeX source and code are included; SVG glyph definitions are not text.
        if (!node.parentElement?.closest('svg,script,style')) nodes.push(node);
      }
      groups = matches(nodes, query.value);
      const pieces = new Map();
      groups.forEach((g, index) => g.segments.forEach(part => {
        if (!pieces.has(part.node)) pieces.set(part.node, []);
        pieces.get(part.node).push({
          ...part,
          index
        });
      }));
      for (const [node, parts] of pieces) {
        const fragment = document.createDocumentFragment();
        let last = 0;
        for (const part of parts) {
          fragment.append(document.createTextNode(node.nodeValue.slice(last, part.start)));
          const mark = document.createElement('mark');
          mark.textContent = node.nodeValue.slice(part.start, part.end);
          mark.setAttribute('data-reading-match', String(part.index));
          fragment.append(mark);
          marks.push(mark);
          (groups[part.index].marks ||= []).push(mark);
          last = part.end;
        }
        fragment.append(document.createTextNode(node.nodeValue.slice(last)));
        node.replaceWith(fragment);
      }
      describe();
    }

    function jump(delta) {
      if (!groups.length) return;
      current = current < 0 ? (delta > 0 ? 0 : groups.length - 1) : (current + delta + groups.length) %
        groups.length;
      groups.forEach((g, i) => g.marks.forEach(m => m.classList.toggle('current-match', i === current)));
      const first = groups[current].marks[0];
      for (let parent = first.parentElement; parent; parent = parent.parentElement)
        if (parent.tagName === 'DETAILS') parent.open = true;
      first.scrollIntoView({
        block: 'center',
        behavior: 'auto'
      });
      describe();
    }
    query.addEventListener('input', apply);
    query.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        jump(event.shiftKey ? -1 : 1);
      }
      if (event.key === 'Escape') {
        query.value = '';
        apply();
      }
    });
    $('reading-prev').addEventListener('click', () => jump(-1));
    $('reading-next').addEventListener('click', () => jump(1));
    $('reading-clear').addEventListener('click', () => {
      query.value = '';
      apply();
      query.focus();
    });

    function enter(name) {
      clearMarks();
      page = name === 'help' ? name : null;
      $('reading-tools').hidden = !page;
      if (page) {
        $('reading-label').textContent = 'Search ' + titles[name];
        query.value = queries[name] || '';
        apply();
      }
    }
    return {
      enter
    };
  }
  const api = {
    ranges,
    matches,
    attach
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MinfluxReading = api;
})(globalThis);
