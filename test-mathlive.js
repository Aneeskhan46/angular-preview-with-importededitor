const { JSDOM } = require('jsdom');
const dom = new JSDOM(`<!DOCTYPE html><p>Hello world</p>`, { url: "http://localhost" });
global.window = dom.window;
global.document = dom.window.document;
global.navigator = dom.window.navigator;
global.HTMLElement = dom.window.HTMLElement;
global.customElements = dom.window.customElements;
global.DOMParser = dom.window.DOMParser;
global.MutationObserver = dom.window.MutationObserver;
global.Event = dom.window.Event;
global.KeyboardEvent = dom.window.KeyboardEvent;

// import mathlive
import('mathlive').then((mathlive) => {
  const mf = new mathlive.MathfieldElement();
  const tests = [
    '\\sim', '!', '@', '\\#', '\\$', '\\%', '\\wedge', '\\&', '\\ast', '\\_',
    '\\texttt{"}', '\\texttt{\\'}', '\\mathord{/}'
  ];
  for (const t of tests) {
    try {
      mf.setValue('');
      mf.executeCommand(['insert', t]);
      const latex = mf.getValue('latex');
      console.log(`SUCCESS: ${t} -> ${latex}`);
    } catch (e) {
      console.log(`ERROR: ${t} -> ${e.message}`);
    }
  }
}).catch(console.error);
