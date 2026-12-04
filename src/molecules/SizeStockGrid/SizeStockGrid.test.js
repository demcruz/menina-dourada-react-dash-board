// src/molecules/SizeStockGrid/SizeStockGrid.test.js
//
// Testes unitários (exemplo) do molecule SizeStockGrid.
// Cobrem o contrato apresentacional/controlado do componente:
//  - renderização dos chips de tamanhos sugeridos;
//  - toggle de tamanho (seleção e remoção) via onToggleTamanho — o pai
//    cria a entrada com estoque default 0 ao selecionar e remove ao desmarcar;
//  - presença condicional do campo de estoque (apenas tamanhos selecionados);
//  - edição do estoque disparando onEstoqueChange(tamanho, valor);
//  - tamanho selecionado fora das sugestões também aparece como chip.
//
// _Requirements: 4.1, 4.3, 4.4, 4.6_

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

import SizeStockGrid from './SizeStockGrid';
import { TAMANHOS_SUGERIDOS } from '../../utils/variantMapper';

// noop handlers reutilizáveis quando o teste não observa a chamada.
const noop = () => {};

describe('SizeStockGrid', () => {
  test('renderiza os chips dos tamanhos sugeridos (default TAMANHOS_SUGERIDOS)', () => {
    render(
      <SizeStockGrid
        tamanhos={[]}
        estoquePorTamanho={{}}
        onToggleTamanho={noop}
        onEstoqueChange={noop}
      />
    );

    // Todo tamanho sugerido deve aparecer como um chip (button) selecionável.
    TAMANHOS_SUGERIDOS.forEach((tamanho) => {
      const chip = screen.getByRole('button', { name: tamanho });
      expect(chip).toBeInTheDocument();
      // Nenhum tamanho selecionado ainda.
      expect(chip).toHaveAttribute('aria-pressed', 'false');
    });
  });

  test('clicar em um tamanho não selecionado dispara onToggleTamanho com o tamanho (pai adiciona default 0)', () => {
    const onToggleTamanho = jest.fn();
    render(
      <SizeStockGrid
        tamanhos={[]}
        estoquePorTamanho={{}}
        onToggleTamanho={onToggleTamanho}
        onEstoqueChange={noop}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'M' }));

    expect(onToggleTamanho).toHaveBeenCalledTimes(1);
    expect(onToggleTamanho).toHaveBeenCalledWith('M');
  });

  test('clicar em um tamanho já selecionado dispara onToggleTamanho para removê-lo', () => {
    const onToggleTamanho = jest.fn();
    render(
      <SizeStockGrid
        tamanhos={['P']}
        estoquePorTamanho={{ P: 0 }}
        onToggleTamanho={onToggleTamanho}
        onEstoqueChange={noop}
      />
    );

    const chip = screen.getByRole('button', { name: 'P' });
    expect(chip).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(chip);

    expect(onToggleTamanho).toHaveBeenCalledTimes(1);
    expect(onToggleTamanho).toHaveBeenCalledWith('P');
  });

  test('campo de estoque aparece apenas para tamanhos selecionados', () => {
    render(
      <SizeStockGrid
        tamanhos={['P']}
        estoquePorTamanho={{ P: 0 }}
        onToggleTamanho={noop}
        onEstoqueChange={noop}
      />
    );

    // O tamanho selecionado 'P' tem um campo de estoque associado ao label 'P'.
    const inputP = screen.getByLabelText('P');
    expect(inputP).toBeInTheDocument();
    expect(inputP).toHaveAttribute('type', 'number');

    // Tamanhos sugeridos NÃO selecionados (ex.: 'M', 'G') não têm campo de
    // estoque — apenas o chip (button), nunca um input associado ao label.
    expect(screen.queryByLabelText('M')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('G')).not.toBeInTheDocument();
  });

  test('editar um campo de estoque dispara onEstoqueChange(tamanho, valor)', () => {
    const onEstoqueChange = jest.fn();
    render(
      <SizeStockGrid
        tamanhos={['P']}
        estoquePorTamanho={{ P: 0 }}
        onToggleTamanho={noop}
        onEstoqueChange={onEstoqueChange}
      />
    );

    const inputP = screen.getByLabelText('P');
    fireEvent.change(inputP, { target: { value: '5' } });

    expect(onEstoqueChange).toHaveBeenCalledTimes(1);
    expect(onEstoqueChange).toHaveBeenCalledWith('P', '5');
  });

  test('tamanho selecionado fora das sugestões também aparece como chip (e com campo de estoque)', () => {
    const tamanhoCustom = 'XG-CUSTOM';
    render(
      <SizeStockGrid
        tamanhos={[tamanhoCustom]}
        estoquePorTamanho={{ [tamanhoCustom]: 3 }}
        onToggleTamanho={noop}
        onEstoqueChange={noop}
        sugestoes={['P', 'M']}
      />
    );

    // O chip do tamanho personalizado é exibido e marcado como selecionado.
    const chipCustom = screen.getByRole('button', { name: tamanhoCustom });
    expect(chipCustom).toBeInTheDocument();
    expect(chipCustom).toHaveAttribute('aria-pressed', 'true');

    // As sugestões continuam presentes como chips não selecionados.
    expect(screen.getByRole('button', { name: 'P' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'M' })).toHaveAttribute('aria-pressed', 'false');

    // Por estar selecionado, o tamanho personalizado tem campo de estoque.
    expect(screen.getByLabelText(tamanhoCustom)).toBeInTheDocument();
  });
});
