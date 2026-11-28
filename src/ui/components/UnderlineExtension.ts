import { RangeSetBuilder, StateEffect, type Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';

export interface DecorationItem {
  id: string;
  from: number;
  to: number;
  color: string;
}

export interface UnderlineHost {
  getFile(): string | null;
  getItems(file: string): DecorationItem[];
}

export const inkmarkUpdateEffect = StateEffect.define<number>();

export function createUnderlineExtension(host: UnderlineHost): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = this.build(view);
      }

      update(update: ViewUpdate): void {
        const forced = update.transactions.some((transaction) =>
          transaction.effects.some((effect) => effect.is(inkmarkUpdateEffect)),
        );
        if (update.docChanged || forced) this.decorations = this.build(update.view);
      }

      private build(view: EditorView): DecorationSet {
        const file = host.getFile();
        if (!file) return Decoration.none;
        const length = view.state.doc.length;
        const items = host
          .getItems(file)
          .map((item) => ({ ...item }))
          .sort((a, b) => a.from - b.from || a.to - b.to);
        const builder = new RangeSetBuilder<Decoration>();
        for (const item of items) {
          const from = Math.max(0, Math.min(item.from, length));
          const to = Math.max(from + 1, Math.min(item.to, length));
          try {
            builder.add(
              from,
              to,
              Decoration.mark({
                class: 'cm-inkmark-underline',
                attributes: {
                  'data-inkmark-id': item.id,
                  'data-inkmark-color': item.color,
                },
              }),
            );
          } catch {
            // overlapping ranges are skipped; the first mark wins
          }
        }
        return builder.finish();
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
