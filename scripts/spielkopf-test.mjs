/**
 * Spielkopf von del-2.org — ohne Netz geprüft.
 *
 * Anlass: Tim meldete, beim Klick auf das laufende Spiel auf der Startseite
 * stehe auf der Spielseite „– : –". Ursache war der Spielkopf: Seit dem Umbau
 * der Seite nennt der Status bei laufenden Partien „2. Drittel (30:57)" statt
 * „Live". Die Textsuche kannte nur „Live" und „Spiel beendet" und ließ den
 * Stand deshalb fallen. Die Ausschnitte unten sind echte Blöcke der Seiten
 * 8632 (live), 8631 (beendet) und 8642 (anstehend) vom 13.12.2026.
 *
 * Aufruf: `npm run test:kopf` (bündelt vorher nach tmp/).
 */
import { spielkopfAus } from '../tmp/spieldetail.mjs';

let fehler = 0;
function pruefe(name, ok, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

const LIVE = `<section class="game-hero game-hero-live">
		<div class="game-hero-match">
			
		<a href="/clubs/starbulls-rosenheim_16" class="game-hero-team game-hero-team-home">
			<img src="https://assets.holema.de/core/logo/G42TKMC7GEYDAX27MQZDEYTBHA" alt="" width="88" height="88">
			<span class="team-name-full">Starbulls Rosenheim</span>
			<span class="team-name-short">SBR</span>
		</a>
			<div class="game-hero-result">
								<div class="game-hero-score">1<span>:</span>0</div>
												<div class="game-hero-status">2. Drittel (30:57)</div>
												<div class="game-hero-periods"><span class="game-hero-period"><small>1.</small>1:0</span><span class="game-hero-period"><small>2.</small>0:0</span></div>
							</div>

			
		<a href="/clubs/ec-kassel-huskies_17" class="game-hero-team game-hero-team-away">
			<img src="https://assets.holema.de/core/logo/G43DSMK7GEYDAX27GIZGEYZUMY" alt="" width="88" height="88">
			<span class="team-name-full">EC Kassel Huskies</span>
			<span class="team-name-short">ECK</span>
		</a>		</div>

				<div class="game-hero-meta"><span><i class="bi bi-calendar3" aria-hidden="true"></i>Spieltag: 25</span><span><i class="bi bi-clock" aria-hidden="true"></i>13.12.26 17:00 Uhr</span><span><i class="bi bi-geo-alt" aria-hidden="true"></i>SPIE Arena</span><span><i class="bi bi-people" aria-hidden="true"></i>3.420 Zuschauer</span></div>
		</section>`;

const BEENDET = `<section class="game-hero game-hero-final">
		<div class="game-hero-match">
			
		<a href="/clubs/ev-landshut_27" class="game-hero-team game-hero-team-home is-winner">
			<img src="https://assets.holema.de/core/logo/G42DOMS7GEYDAX27GFTDAMBZMU" alt="" width="88" height="88">
			<span class="team-name-full">EV Landshut</span>
			<span class="team-name-short">EVL</span>
		</a>
			<div class="game-hero-result">
								<div class="game-hero-score">3<span>:</span>2</div>
												<div class="game-hero-status">Spiel beendet</div>
												<div class="game-hero-periods"><span class="game-hero-period"><small>1.</small>1:0</span><span class="game-hero-period"><small>2.</small>2:0</span><span class="game-hero-period"><small>3.</small>0:2</span></div>
							</div>

			
		<a href="/clubs/blue-devils-weiden_73" class="game-hero-team game-hero-team-away is-loser">
			<img src="https://assets.holema.de/core/logo/GY3DINS7GEYDAX27ME4TENLFGQ" alt="" width="88" height="88">
			<span class="team-name-full">Blue Devils Weiden</span>
			<span class="team-name-short">BDW</span>
		</a>		</div>

				<div class="game-hero-meta"><span><i class="bi bi-calendar3" aria-hidden="true"></i>Spieltag: 24</span><span><i class="bi bi-clock" aria-hidden="true"></i>11.12.26 19:30 Uhr</span><span><i class="bi bi-geo-alt" aria-hidden="true"></i>VR-Bank Landshut Arena</span><span><i class="bi bi-people" aria-hidden="true"></i>3.680 Zuschauer</span></div>
		</section>`;

const ANSTEHEND = `<section class="game-hero game-hero-upcoming">
		<div class="game-hero-match">
			
		<a href="/clubs/ec-bad-nauheim_45" class="game-hero-team game-hero-team-home">
			<img src="https://assets.holema.de/core/logo/G4ZTAOC7GEYDAX27GRSTAOJWGY" alt="" width="88" height="88">
			<span class="team-name-full">EC Bad Nauheim</span>
			<span class="team-name-short">ECN</span>
		</a>
			<div class="game-hero-result">
								<div class="game-hero-score is-vs">vs</div>
												<div class="game-hero-status">Noch nicht gestartet</div>
											</div>

			
		<a href="/clubs/starbulls-rosenheim_16" class="game-hero-team game-hero-team-away">
			<img src="https://assets.holema.de/core/logo/G42TKMC7GEYDAX27MQZDEYTBHA" alt="" width="88" height="88">
			<span class="team-name-full">Starbulls Rosenheim</span>
			<span class="team-name-short">SBR</span>
		</a>		</div>

				<div class="game-hero-meta"><span><i class="bi bi-calendar3" aria-hidden="true"></i>Spieltag: 26</span><span><i class="bi bi-clock" aria-hidden="true"></i>18.12.26 19:30 Uhr</span><span><i class="bi bi-geo-alt" aria-hidden="true"></i>Colonel-Knight-Stadion</span></div>
		</section>`;

const live = spielkopfAus(LIVE);
pruefe('live: Vereine', live?.heim === 'Starbulls Rosenheim' && live?.gast === 'EC Kassel Huskies',
  JSON.stringify([live?.heim, live?.gast]));
pruefe('live: Kürzel', live?.heimKurz === 'SBR' && live?.gastKurz === 'ECK');
pruefe('live: Stand', live?.heimTore === 1 && live?.gastTore === 0, JSON.stringify([live?.heimTore, live?.gastTore]));
pruefe('live: Status', live?.status === '2. Drittel (30:57)', String(live?.status));
pruefe('live: nicht beendet', live?.beendet === false);

const beendet = spielkopfAus(BEENDET);
pruefe('beendet: Vereine', beendet?.heim === 'EV Landshut' && beendet?.gast === 'Blue Devils Weiden',
  JSON.stringify([beendet?.heim, beendet?.gast]));
pruefe('beendet: Stand', beendet?.heimTore === 3 && beendet?.gastTore === 2, JSON.stringify([beendet?.heimTore, beendet?.gastTore]));
pruefe('beendet: Flag', beendet?.beendet === true);

const anstehend = spielkopfAus(ANSTEHEND);
pruefe('anstehend: Vereine', anstehend?.heim === 'EC Bad Nauheim' && anstehend?.gast === 'Starbulls Rosenheim',
  JSON.stringify([anstehend?.heim, anstehend?.gast]));
pruefe('anstehend: kein Stand', anstehend?.heimTore === null && anstehend?.gastTore === null);
pruefe('anstehend: Status', anstehend?.status === 'Noch nicht gestartet', String(anstehend?.status));
pruefe('anstehend: nicht beendet', anstehend?.beendet === false);

pruefe('ohne Spielkopf: null', spielkopfAus('<div>nichts</div>') === null);

if (fehler > 0) {
  console.error(`\n${fehler} Prüfung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log('\nSpielkopf: alle Prüfungen grün.');
