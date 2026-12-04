// src/molecules/SizeStockGrid/SizeStockGrid.js
//
// Molecule: grade tamanho×estoque por cor (feature: product-color-size-variants).
//
// Componente controlado e apresentacional. Renderiza os tamanhos sugeridos
// como "chips" selecionáveis e, para cada tamanho selecionado, um campo de
// estoque correspondente ao Item_de_Estoque (cor+tamanho).
//
// Contrato (props):
//   - tamanhos: string[]                               (selecionados)
//   - estoquePorTamanho: Record<string, number|string> ({ P: 10, M: 5, G: 0 })
//   - onToggleTamanho: (tamanho: string) => void        (o pai cria/remove a
//       entrada em estoquePorTamanho — default 0 ao selecionar)
//   - onEstoqueChange: (tamanho: string, valor: string) => void
//   - sugestoes / tamanhosSugeridos: string[]           (opcional; default
//       TAMANHOS_SUGERIDOS)
//
// Comportamento:
//   - Selecionar um tamanho dispara onToggleTamanho (o pai cria a entrada em
//     estoquePorTamanho com default 0 — Req 4.6).
//   - Desmarcar um tamanho dispara onToggleTamanho (o pai remove a entrada).
//   - O campo de estoque é exibido apenas para tamanhos selecionados (Req 4.4).
//   - _Requirements: 4.1, 4.3, 4.4, 4.6_
import React from 'react';
import { TAMANHOS_SUGERIDOS } from '../../utils/variantMapper';
import './SizeStockGrid.css';

const SizeStockGrid = ({
  tamanhos = [],
  estoquePorTamanho = {},
  onToggleTamanho,
  onEstoqueChange,
  sugestoes,
  tamanhosSugeridos
}) => {
  // Aceita `sugestoes` (nome do contrato de design) ou `tamanhosSugeridos`,
  // com fallback para a constante compartilhada TAMANHOS_SUGERIDOS.
  const base = Array.isArray(sugestoes)
    ? sugestoes
    : Array.isArray(tamanhosSugeridos)
      ? tamanhosSugeridos
      : TAMANHOS_SUGERIDOS;

  const selecionados = Array.isArray(tamanhos) ? tamanhos : [];
  const selecionadosSet = new Set(selecionados);

  // Lista de chips exibidos = sugestões + tamanhos selecionados que não
  // constam nas sugestões (ex.: tamanhos personalizados vindos de edição),
  // preservando a ordem (sugestões primeiro, depois os extras selecionados).
  const chips = [...base];
  selecionados.forEach((t) => {
    if (!chips.includes(t)) chips.push(t);
  });

  const handleToggle = (tamanho) => {
    if (typeof onToggleTamanho === 'function') onToggleTamanho(tamanho);
  };

  const handleEstoque = (tamanho, valor) => {
    if (typeof onEstoqueChange === 'function') onEstoqueChange(tamanho, valor);
  };

  return (
    <div className="size-stock-grid">
      <div className="size-stock-chips" role="group" aria-label="Tamanhos disponíveis">
        {chips.map((tamanho) => {
          const isSelected = selecionadosSet.has(tamanho);
          return (
            <button
              key={tamanho}
              type="button"
              className={`size-chip ${isSelected ? 'size-chip-selected' : ''}`}
              aria-pressed={isSelected}
              onClick={() => handleToggle(tamanho)}
            >
              {tamanho}
            </button>
          );
        })}
      </div>

      {selecionados.length > 0 && (
        <div className="size-stock-fields">
          <p className="size-stock-fields-label">Estoque por tamanho</p>
          <div className="size-stock-fields-list">
            {/* Exibe o campo de estoque apenas para tamanhos selecionados (Req 4.4). */}
            {selecionados.map((tamanho) => {
              const valor = estoquePorTamanho && estoquePorTamanho[tamanho] != null
                ? estoquePorTamanho[tamanho]
                : '';
              const inputId = `estoque-${tamanho}`;
              return (
                <div key={tamanho} className="size-stock-field">
                  <label htmlFor={inputId} className="size-stock-field-label">
                    {tamanho}
                  </label>
                  <input
                    id={inputId}
                    type="number"
                    min="0"
                    step="1"
                    className="size-stock-field-input"
                    value={valor}
                    placeholder="0"
                    onChange={(e) => handleEstoque(tamanho, e.target.value)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default SizeStockGrid;
