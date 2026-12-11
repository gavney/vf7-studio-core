import React, { useEffect, useRef, useState } from 'react';
import * as Blockly from 'blockly';
import type { RuleBlock } from '../types/game';

interface BlocklyRulesEditorProps {
  rules: RuleBlock[];
  onChange: (rules: RuleBlock[]) => void;
}

let blocksRegistered = false;

function registerSberBlocks() {
  if (blocksRegistered) return;
  blocksRegistered = true;

  Blockly.defineBlocksWithJsonArray([
    {
      type: 'sber_rule_block',
      message0: 'Когда %1 Если %2 Тогда %3',
      args0: [
        {
          type: 'field_dropdown',
          name: 'WHEN',
          options: [
            ['коснулся звезды / бонуса', 'touch:star'],
            ['коснулся ловушки', 'touch:hazard'],
            ['дошёл до цели', 'touch:goal'],
            ['кликнул по кнопке', 'touch:click'],
            ['старт игры', 'start:game'],
          ],
        },
        {
          type: 'field_dropdown',
          name: 'IF',
          options: [
            ['всегда', 'always'],
            ['есть предмет', 'has:item'],
            ['счёт >= 10', 'score>=10'],
          ],
        },
        {
          type: 'field_dropdown',
          name: 'THEN',
          options: [
            ['+1 к счёту', 'score:+1'],
            ['на чекпоинт', 'respawn:checkpoint'],
            ['победа (финал)', 'win'],
            ['показать диалог', 'dialog:Сценарий запущен'],
          ],
        },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: '#1E823A',
      tooltip: 'Безопасное правило из закрытого словаря действий',
    },
  ]);
}

const TOOLBOX = {
  kind: 'flyoutToolbox',
  contents: [{ kind: 'block', type: 'sber_rule_block' }],
};

export const BlocklyRulesEditor: React.FC<BlocklyRulesEditorProps> = ({
  rules,
  onChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    registerSberBlocks();
    const workspace = Blockly.inject(el, {
      toolbox: TOOLBOX,
      scrollbars: true,
      trashcan: true,
      grid: { spacing: 20, length: 2, colour: '#E2E2DC', snap: true },
      zoom: { controls: false, wheel: false, startScale: 0.9 },
    });
    workspaceRef.current = workspace;

    // Заполняем начальными блоками из rules
    let prevBlock: Blockly.Block | null = null;
    for (const rule of rules.slice(0, 6)) {
      const block = workspace.newBlock('sber_rule_block');
      const whenField = block.getField('WHEN');
      const ifField = block.getField('IF');
      const thenField = block.getField('THEN');
      if (whenField) whenField.setValue(rule.when);
      if (ifField) ifField.setValue(rule.ifCond || 'always');
      if (thenField) thenField.setValue(rule.then);
      block.initSvg();
      block.render();
      if (prevBlock && prevBlock.nextConnection && block.previousConnection) {
        prevBlock.nextConnection.connect(block.previousConnection);
      } else {
        block.moveBy(16, 16);
      }
      prevBlock = block;
    }

    const listener = (event: Blockly.Events.Abstract) => {
      if (event.isUiEvent) return;
      const topBlocks = workspace.getTopBlocks(true);
      const nextRules: RuleBlock[] = [];
      for (const top of topBlocks) {
        let curr: Blockly.Block | null = top;
        while (curr) {
          if (curr.type === 'sber_rule_block') {
            const whenVal = String(curr.getFieldValue('WHEN') ?? 'touch:star');
            const ifVal = String(curr.getFieldValue('IF') ?? 'always');
            const thenVal = String(curr.getFieldValue('THEN') ?? 'score:+1');
            nextRules.push({
              when: whenVal,
              ...(ifVal !== 'always' ? { ifCond: ifVal } : {}),
              then: thenVal,
            });
          }
          curr = curr.getNextBlock();
        }
      }

      if (nextRules.length === 0) {
        setHint('Подсказка ИИ: перетащите хотя бы один блок «Когда → Если → Тогда» из панели слева.');
      } else if (!nextRules.some((r) => r.then === 'win')) {
        setHint('Подсказка ИИ: добавьте блок со следствием «победа (финал)», чтобы игру можно было завершить.');
      } else {
        setHint(null);
      }

      onChangeRef.current(nextRules);
    };

    workspace.addChangeListener(listener);

    return () => {
      workspace.removeChangeListener(listener);
      workspace.dispose();
      workspaceRef.current = null;
    };
    // Инициализируем при открытии вкладки Blockly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="w-full h-[230px] rounded-[6px] border border-[var(--border-subtle)] bg-[#F9F8F6] overflow-hidden"
      />
      {hint && (
        <div className="px-3 py-1.5 rounded-[4px] bg-[#F6F1E2] border border-[#DFC78B] text-[11.5px] text-[#664D11]">
          {hint}
        </div>
      )}
    </div>
  );
};
