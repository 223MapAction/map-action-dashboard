// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act, render, cleanup } from '@testing-library/react';
import { useEtatSession, useDefilementMemorise } from './useMemoireListe';

afterEach(cleanup);

describe('useEtatSession', () => {
  beforeEach(() => sessionStorage.clear());

  it('retrouve la valeur après un démontage, comme au retour d\'un détail', () => {
    const premier = renderHook(() => useEtatSession('test.statut', ''));
    act(() => premier.result.current[1]('resolved'));
    premier.unmount();

    const second = renderHook(() => useEtatSession('test.statut', ''));
    expect(second.result.current[0]).toBe('resolved');
  });

  it('accepte une fonction de mise à jour', () => {
    const { result } = renderHook(() => useEtatSession('test.n', 1));
    act(() => result.current[1]((n) => n + 1));
    expect(result.current[0]).toBe(2);
    expect(JSON.parse(sessionStorage.getItem('test.n'))).toBe(2);
  });

  it('rend la valeur initiale si le stockage est illisible', () => {
    sessionStorage.setItem('test.casse', '{pas du json');
    const { result } = renderHook(() => useEtatSession('test.casse', 'defaut'));
    expect(result.current[0]).toBe('defaut');
  });
});

describe('useDefilementMemorise', () => {
  beforeEach(() => sessionStorage.clear());

  const Liste = ({ pret }) => {
    const repere = useDefilementMemorise('test.defilement', pret);
    return (
      <div data-testid="defilant" style={{ overflowY: 'auto' }}>
        <ul ref={repere} />
      </div>
    );
  };

  it('rend la position gardée quand la liste est prête', () => {
    sessionStorage.setItem('test.defilement', '840');
    const { getByTestId } = render(<Liste pret />);
    // jsdom ne calcule pas de hauteur : sans conteneur défilant mesurable,
    // la position revient à la page.
    const page = document.scrollingElement || document.documentElement;
    expect(page.scrollTop + getByTestId('defilant').scrollTop).toBe(840);
  });

  it('ne touche à rien tant que la liste n\'est pas prête', () => {
    sessionStorage.setItem('test.defilement', '840');
    const page = document.scrollingElement || document.documentElement;
    page.scrollTop = 0;
    render(<Liste pret={false} />);
    expect(page.scrollTop).toBe(0);
  });
});
