-- Référentiels issus du catalogue ESME Executive Education 2027 et des règles de la cellule.

insert into public.familles (code, libelle, couleur_bandeau, couleur_titre, couleur_cartouche, couleur_ref, couleur_plus, ordre) values
  ('ENERGIES',   'Énergies & services',            '#3D276E', '#FFFFFF', '#F4ABBF', '#EB63A0', '#EB63A0', 1),
  ('INDUSTRIE',  'Industrie',                      '#174290', '#FFFFFF', '#F4ABBF', '#EB63A0', '#EB63A0', 2),
  ('NUMERIQUE',  'Numérique',                      '#6A2B62', '#FFFFFF', '#F4ABBF', '#EB63A0', '#EB63A0', 3),
  ('MANAGEMENT', 'Management de la transformation', '#F4ABBF', '#174290', '#FFFFFF', '#174290', '#174290', 4);

insert into public.thematiques (code, libelle, famille, ordre) values
  ('ENR',   'Smart grids – ENR',                  'ENERGIES', 1),
  ('PV',    'Smart grids – ENR',                  'ENERGIES', 2),
  ('SGRID', 'Smart grids – ENR',                  'ENERGIES', 3),
  ('STK',   'Smart grids – ENR',                  'ENERGIES', 4),
  ('HT',    'Réseaux et infrastructures',         'ENERGIES', 5),
  ('ENRJ',  'Efficacité énergétique',             'ENERGIES', 6),
  ('DATAC', 'Datacenter',                         'ENERGIES', 7),
  ('FA',    'Fabrication additive',               'INDUSTRIE', 10),
  ('DL',    'Fabrication additive',               'INDUSTRIE', 11),
  ('IA',    'Intelligence artificielle',          'NUMERIQUE', 20),
  ('CYB',   'Cybersécurité',                      'NUMERIQUE', 21),
  ('LEAD',  'Leadership',                         'MANAGEMENT', 30),
  ('INTR',  'Intrapreneuriat',                    'MANAGEMENT', 31),
  ('PROJ',  'Management de projets complexes',    'MANAGEMENT', 32),
  ('STRA',  'Stratégie',                          'MANAGEMENT', 33),
  ('SOFT',  'Soft skills',                        'MANAGEMENT', 34);

insert into public.catalogue_existant (ref, titre, thematique, modalite, duree_jours, duree_heures, page) values
  ('ENR 100',   '360° sur les modèles de production d''énergies renouvelables', 'ENR', 'Présentiel', 2, 14, 12),
  ('PV 100',    'Étude, dimensionnement et conception des installations photovoltaïques', 'PV', 'Présentiel', 3, 21, 13),
  ('PV 110',    'Photovoltaïque : performance, maintenance et maîtrise des risques', 'PV', 'Présentiel', 1, 7, 14),
  ('PV 250',    'Maîtrisez les risques de financement et d''assurance des installations photovoltaïques', 'PV', 'Présentiel', 1, 7, 15),
  ('SGRID 100', 'Smart Grids : construire les réseaux de demain', 'SGRID', 'Présentiel', 1, 7, 16),
  ('STK 100',   'Le stockage d''énergie : un nouveau relais de croissance', 'STK', 'Présentiel', 2, 14, 17),
  ('HT 100',    'Maîtrisez les ouvrages de distribution publique BT et HTA', 'HT', 'Présentiel', 3, 21, 18),
  ('HT 200',    'Concevez des installations électriques HTA/BT', 'HT', 'Présentiel', 3, 21, 19),
  ('HT 300',    'Maîtrisez l''environnement des postes HTB', 'HT', 'Présentiel', 4, 28, 20),
  ('ENRJ 200',  'Maîtrisez l''optimisation énergétique des bâtiments', 'ENRJ', 'Présentiel', 2, 14, 21),
  ('ENRJ 210',  'Concevez un système énergétique performant pour le bâtiment', 'ENRJ', 'Présentiel ou distanciel', 2, 14, 22),
  ('DATAC 200', 'Concevez les installations énergétiques d''un DATACENTER', 'DATAC', 'Présentiel', 2, 14, 23),
  ('FA 400',    'Design for additive manufacturing', 'FA', 'Présentiel', 2, 14, 26),
  ('FA 410',    'Intégrez la Fabrication additive dans vos processus de création produit', 'FA', 'Présentiel', 1, 7, 27),
  ('FA 420',    'Numérisation 3D & Fabrication additive', 'FA', 'Présentiel', 1, 7, 28),
  ('DL 100',    'Intégrez la découpe laser CO2 dans vos processus de création produit', 'DL', 'Présentiel', 1, 7, 29),
  ('IA 100',    'Executive Bootcamp : concevez votre stratégie IA', 'IA', 'Présentiel', 1, 7, 32),
  ('IA 200',    'Appels d''offres : analysez efficacement un DCE avec l''IA', 'IA', 'Présentiel', 1, 7, 33),
  ('IA 300',    'Exploitez pleinement l''IA générative grâce au prompt engineering', 'IA', 'Distanciel ou présentiel', 0.5, 3.5, 34),
  ('IA 310',    'Renforcez votre prospection commerciale avec l''IA', 'IA', 'Présentiel', 1, 7, 35),
  ('IA 400',    'IA dans le BTP : ce que l''IA change pour vous', 'IA', 'Présentiel', 0.5, 3.5, 36),
  ('IA 410',    'IA pour vos chantiers : augmentez votre productivité grâce à l''IA', 'IA', 'Présentiel', 0.5, 3.5, 37),
  ('IA 420',    'Créez une assistance IA adaptée à votre métier', 'IA', 'Présentiel', 1, 7, 38),
  ('CYB 100',   'Pilotez la cybersécurité au niveau stratégique', 'CYB', 'Présentiel', 1, 7, 39),
  ('CYB 110',   'Agir en situation de cyber-crise', 'CYB', 'Présentiel', 1, 7, 40),
  ('CYB 300',   'Sensibilisation à la cybersécurité en entreprise', 'CYB', 'Présentiel', 1, 7, 41),
  ('LEAD 100',  'Performance collective : clés relationnelles et situationnelles', 'LEAD', 'Présentiel', 2, 14, 44),
  ('LEAD 200',  'Développer son leadership', 'LEAD', 'Présentiel', 2, 14, 45),
  ('LEAD 300',  'Prospective, vision stratégique & agilité décisionnelle', 'LEAD', 'Présentiel', 3, 21, 46),
  ('INTR 100',  'Parcours Ingénieur Intrapreneur', 'INTR', 'Présentiel', 10, 70, 47),
  ('INTR 110',  'Construire une stratégie cohérente', 'INTR', 'Présentiel', 2, 14, 48),
  ('INTR 120',  'Décider en toutes circonstances', 'INTR', 'Présentiel', 2, 14, 49),
  ('INTR 130',  'Décrypter l''humain pour manager', 'INTR', 'Présentiel', 2, 14, 50),
  ('INTR 140',  'Adopter une posture adaptée', 'INTR', 'Présentiel', 2, 14, 51),
  ('INTR 150',  'Mener les changements avec succès', 'INTR', 'Présentiel', 2, 14, 52),
  ('PROJ 100',  'Les fondamentaux du management de projets complexes', 'PROJ', 'Présentiel', 4, 28, 53),
  ('PROJ 210',  'Facilitez la prise de décision dans les projets complexes', 'PROJ', 'Présentiel', 1, 7, 54),
  ('PROJ 220',  'Executive Bootcamp : simulations de projets complexes', 'PROJ', 'Présentiel', 2, 14, 55),
  ('PROJ 230',  'Les fondamentaux du Contract Management', 'PROJ', 'Présentiel', 2, 14, 56),
  ('PROJ 240',  'Executive Bootcamp : savoir négocier un contrat sous pression', 'PROJ', 'Présentiel', 1, 7, 57),
  ('PROJ 250',  'Pilotez efficacement les acteurs d''un projet de construction', 'PROJ', 'Présentiel', 2, 14, 58),
  ('STRA 100',  'Créez votre vision business et votre plan d''action', 'STRA', 'Présentiel', 2, 14, 59),
  ('STRA 101',  'Partagez votre vision avec votre CoDir pour co-construire un plan d''action opérationnel', 'STRA', 'Présentiel', 4, 28, 60),
  ('STRA 110',  'Créez un plan d''action immédiat sur un sujet critique', 'STRA', 'Présentiel', 4, 28, 61),
  ('STRA 300',  'Managez en transversal pour coordonner une équipe sans lien hiérarchique', 'STRA', 'Présentiel', 2, 14, 62),
  ('SOFT 100',  'Cohésion Intergénérationnelle', 'SOFT', 'Présentiel', 1, 7, 63),
  ('SOFT 110',  'Prendre la parole en public : l''expérience théâtrale au service de l''impact professionnel', 'SOFT', 'Présentiel', 2, 14, 64),
  ('SOFT 300',  'La communication au service du changement', 'SOFT', 'Présentiel', 2, 14, 65);

insert into public.score_criteres (code, libelle, poids, ordre) values
  ('alignement',      'Alignement avec les 6 enjeux et la signature pédagogique', 20, 1),
  ('demande',         'Demande marché (secteurs, offres d''emploi, appels d''offres)', 20, 2),
  ('urgence',         'Urgence réglementaire / obligation de compétences', 15, 3),
  ('differenciation', 'Différenciation vs offre existante (niche, à la pointe)', 15, 4),
  ('faisabilite',     'Faisabilité ESME (pas de plateau technique, intervenants experts)', 15, 5),
  ('financabilite',   'Finançabilité (OPCO, CPF, POEI, FNE…)', 15, 6);

insert into public.reglages (cle, valeur) values
  ('modeles', '{"conception": "claude-opus-5-5", "courant": "claude-sonnet-5-5"}'),
  ('mentions', '{
     "referente_handicap": "Aude Bosvieux",
     "contact_handicap": "aude.bosvieux@esme.fr",
     "nda": "11941432494",
     "nda_mention": "Cet enregistrement ne vaut pas agrément de l''État",
     "contact": "Nous contacter : 01 56 20 62 04 – executive-education@esme.fr"
   }'),
  ('veille', '{"planification": "hebdomadaire", "jour": "lundi"}');
