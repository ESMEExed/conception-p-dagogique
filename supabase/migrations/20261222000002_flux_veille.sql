-- Nouveaux flux de veille : formation professionnelle, qualité Qualiopi, opportunités de formation.
-- « sectorielle » et « pedagogique » restent valides pour les notes déjà enregistrées.
alter type public.flux_veille add value if not exists 'formation_pro';
alter type public.flux_veille add value if not exists 'qualite';
alter type public.flux_veille add value if not exists 'opportunites';
