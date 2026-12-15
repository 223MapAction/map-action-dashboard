import { describe, expect, it } from 'vitest';
import { cibleComplete, messageErreur, pluriel } from './annonces_service';

describe('annonces', () => {
  it('demande une précision pour une zone ou une personne', () => {
    expect(cibleComplete('all_citizens', '')).toBe(true);
    expect(cibleComplete('field_agents', '')).toBe(true);
    expect(cibleComplete('zone', '  ')).toBe(false);
    expect(cibleComplete('zone', 'Kati')).toBe(true);
    expect(cibleComplete('user', '')).toBe(false);
  });

  it("reprend le message d'erreur de l'API", () => {
    expect(messageErreur({ response: { data: { detail: 'Aucun destinataire pour cette cible.' } } }))
      .toBe('Aucun destinataire pour cette cible.');
    expect(messageErreur(new Error('réseau'))).toMatch(/n'a pas abouti/);
  });

  it('accorde au pluriel', () => {
    expect(pluriel(1, 'personne')).toBe('1 personne');
    expect(pluriel(3, 'personne')).toBe('3 personnes');
  });
});
