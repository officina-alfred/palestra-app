# palestra-app

Ferro — diario allenamenti personale.

PWA in italiano per registrare allenamenti personali. È una pagina statica: non usa backend, login, analytics o servizi a pagamento. Schede, sessioni e modifiche al catalogo si salvano in IndexedDB nel browser del dispositivo.

## Avvio

Apri il sito pubblicato su GitHub Pages dal telefono e aggiungilo alla schermata Home. Il service worker memorizza i file dell'app per l'uso offline. I dati personali non vengono inclusi nei file pubblicati; per trasferirli usa **Backup → Esporta backup JSON**.

## Pubblicazione

GitHub Pages pubblica i file statici dalla branch `main` alla root. Non è richiesta una fase di build.
