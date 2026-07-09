import { Directive, ElementRef, Input, OnChanges } from '@angular/core';

@Directive({
  selector: '[digiMathjax]'
})
export class MathjaxDirective implements OnChanges {
  @Input('digiMathjax') content = '';

  constructor(private el: ElementRef) {}

  private cleanLatexForPreview(latex: string): string {
    if (!latex) return '';
    let result = '';
    let i = 0;
    while (i < latex.length) {
      let pos = latex.indexOf('\\placeholder', i);
      if (pos === -1) {
        result += latex.slice(i);
        break;
      }
      result += latex.slice(i, pos);
      i = pos + '\\placeholder'.length;

      if (latex[i] === '[') {
        let bracketCount = 1;
        i++;
        while (i < latex.length && bracketCount > 0) {
          if (latex[i] === '[') bracketCount++;
          else if (latex[i] === ']') bracketCount--;
          i++;
        }
      }

      if (latex[i] === '{') {
        let braceCount = 1;
        let start = i + 1;
        i++;
        while (i < latex.length && braceCount > 0) {
          if (latex[i] === '{') braceCount++;
          else if (latex[i] === '}') braceCount--;
          i++;
        }
        let content = latex.slice(start, i - 1);
        if (content.trim() === '') {
          result += '\\quad ';
        } else {
          result += content;
        }
      }
    }
    return result;
  }

  ngOnChanges(): void {
    let processedContent = this.content || '';
    if (typeof processedContent === 'string') {
      const regex = /<mspace\b[^>]*\blinebreak=\\?["']newline\\?["'][^>]*>(?:&nbsp;|\s)*<\/mspace>|<mspace\b[^>]*\blinebreak=\\?["']newline\\?["'][^>]*\/>/gi;
      processedContent = processedContent.replace(regex, '</math><br/><math xmlns="http://www.w3.org/1998/Math/MathML">');
    }
    this.el.nativeElement.innerHTML = processedContent;

    const mathTexSpans = this.el.nativeElement.querySelectorAll('span.math-tex');
    mathTexSpans.forEach((span: HTMLElement) => {
      const latex = span.getAttribute('data-latex') || span.textContent || '';

      const mf = document.createElement('math-field') as any;
      mf.setAttribute('read-only', '');
      mf.style.display = 'inline-block';
      mf.style.verticalAlign = 'middle';
      mf.style.border = 'none';
      mf.style.background = 'transparent';
      mf.style.outline = 'none';
      mf.style.padding = '0 2px';
      mf.style.margin = '0 1px';
      mf.style.fontSize = 'inherit';
      mf.style.minHeight = 'auto';

      const cleanedLatex = this.cleanLatexForPreview(latex);

      const stripText = (src: string): string => {
        let result = '';
        let i = 0;
        const needle = '\\text{';
        while (i < src.length) {
          const pos = src.indexOf(needle, i);
          if (pos === -1) {
            result += src.slice(i);
            break;
          }
          result += src.slice(i, pos);
          let depth = 1;
          let j = pos + needle.length;
          while (j < src.length && depth > 0) {
            if (src[j] === '{') depth++;
            else if (src[j] === '}') depth--;
            j++;
          }
          result += src.slice(pos + needle.length, j - 1);
          i = j;
        }
        return result;
      };
      
      const finalLatex = stripText(cleanedLatex);

      requestAnimationFrame(() => {
        if ((window as any).__cme_macros) {
          mf.macros = { ...mf.macros, ...(window as any).__cme_macros };
        }
        if (mf.setValue) {
          mf.setValue(finalLatex);
        } else {
          mf.value = finalLatex;
        }
      });

      span.replaceWith(mf);
    });
  }
}
