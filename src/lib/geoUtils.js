// French country name mapping for geolocation display
const COUNTRY_FR = {
  "France": "France", "United States": "États-Unis", "United Kingdom": "Royaume-Uni",
  "Germany": "Allemagne", "Spain": "Espagne", "Italy": "Italie", "Belgium": "Belgique",
  "Switzerland": "Suisse", "Canada": "Canada", "Morocco": "Maroc", "Algeria": "Algérie",
  "Tunisia": "Tunisie", "Senegal": "Sénégal", "Ivory Coast": "Côte d'Ivoire",
  "Cameroon": "Cameroun", "Congo": "Congo", "Gabon": "Gabon", "Madagascar": "Madagascar",
  "Mali": "Mali", "Burkina Faso": "Burkina Faso", "Guinea": "Guinée", "Togo": "Togo",
  "Benin": "Bénin", "Niger": "Niger", "Chad": "Tchad", "Rwanda": "Rwanda",
  "Burundi": "Burundi", "Mauritania": "Mauritanie", "Netherlands": "Pays-Bas",
  "Portugal": "Portugal", "Luxembourg": "Luxembourg", "China": "Chine", "Japan": "Japon",
  "South Korea": "Corée du Sud", "India": "Inde", "Brazil": "Brésil",
  "Argentina": "Argentine", "Mexico": "Mexique", "Australia": "Australie",
  "Russia": "Russie", "South Africa": "Afrique du Sud", "Egypt": "Égypte",
  "Nigeria": "Nigéria", "Ghana": "Ghana", "United Arab Emirates": "Émirats Arabes Unis",
  "Saudi Arabia": "Arabie Saoudite", "Qatar": "Qatar", "Turkey": "Turquie",
  "Thailand": "Thaïlande", "Singapore": "Singapour", "Indonesia": "Indonésie",
  "Malaysia": "Malaisie", "Vietnam": "Vietnam", "Philippines": "Philippines",
  "Sweden": "Suède", "Norway": "Norvège", "Denmark": "Danemark", "Finland": "Finlande",
  "Ireland": "Irlande", "Austria": "Autriche", "Greece": "Grèce", "Poland": "Pologne",
  "Czech Republic": "Tchéquie", "Romania": "Roumanie", "Hungary": "Hongrie",
  "Reunion": "La Réunion", "Guadeloupe": "Guadeloupe", "Martinique": "Martinique",
  "French Guiana": "Guyane française", "Monaco": "Monaco", "Andorra": "Andorre",
};

export function frenchCountry(name) {
  return COUNTRY_FR[name] || name || "Inconnu";
}