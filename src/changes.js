// What changed in each release, in plain words for learners, newest first.
// A new entry is written at the top whenever a release goes out
// (docs/interface.md, "What's new"). `id` tells the entries apart and is the
// release's date; a second release on the same day gets "-2" after it.
// `items` are in English; from 2026-10-22-2 on, an entry also has its lines
// in Italian (`it`) and German (`de`), shown to readers in that language
// (whatsNew.js). The entries before stay in English (the owner, 2026-10-22).
// Each line is a short sentence about what a learner will notice, not how it
// was built. `toldBy`: a pop-up of its own that says the same, after which
// the entry is left out (hskOffer.js). Characters in a line are written in their traditional forms
// (whatsNew.js marks them so).

import { formatDate } from './text.js';

export const CHANGES = [
  {
    id: '2027-01-02',
    items: [
      'Writing: more natural handwriting is accepted. This covers strokes joined in one go, as in 連, 建, 熟 and 除, the small 幺 of 斷, and a second stroke order for 於, 吸, 樓 and 數.',
      'In traditional, 韋 and characters with it, such as 圍 and 韓, are now taught in Taiwan\'s stroke order. 虛 and 噓 have a more natural order in traditional. The old orders are still accepted.',
      'Review shows how many cards are left. You can turn this off in Settings › Daily study.',
      'Closing a word you have changed asks whether to save. Removing words, replacing your data and starting over now have a red button, and Enter cancels.',
      'The introduction is shorter and clearer, and the Words tab has a dictionary search and ways to start when you have no words yet.',
      'Fixes: tapping twice at the end of a lesson no longer counts the word twice, and "Learn new words" after Review no longer goes past your daily goal by itself.',
    ],
    it: [
      'Scrittura: viene accettata una grafia più naturale. Vale per i tratti uniti in uno solo, come in 連, 建, 熟 e 除, per il piccolo 幺 di 斷 e per un secondo ordine dei tratti in 於, 吸, 樓 e 數.',
      'In tradizionale, 韋 e i caratteri che lo contengono, come 圍 e 韓, si insegnano ora nell\'ordine dei tratti di Taiwan. 虛 e 噓 hanno un ordine più naturale in tradizionale. Gli ordini precedenti sono ancora accettati.',
      'Il ripasso mostra quante carte restano. Puoi disattivarlo in Impostazioni › Studio quotidiano.',
      'Se chiudi una parola che hai modificato, l\'app chiede se salvare. Per rimuovere parole, sostituire i dati e ricominciare c\'è ora un pulsante rosso, e Invio annulla.',
      'L\'introduzione è più breve e chiara, e la scheda Parole offre la ricerca nel dizionario e alcuni modi per iniziare quando non hai ancora parole.',
      'Correzioni: toccare due volte alla fine di una lezione non conta più la parola due volte, e imparare nuove parole dopo il ripasso non supera più da solo l\'obiettivo del giorno.',
    ],
    de: [
      'Schreiben: Eine natürlichere Handschrift wird akzeptiert. Das gilt für Striche, die in einem Zug geschrieben werden, wie in 連, 建, 熟 und 除, für das kleine 幺 in 斷 und für eine zweite Strichfolge bei 於, 吸, 樓 und 數.',
      'Im traditionellen Chinesisch werden 韋 und Zeichen damit, etwa 圍 und 韓, jetzt in der Strichfolge Taiwans gelehrt. 虛 und 噓 haben dort eine natürlichere Strichfolge. Die bisherigen Strichfolgen werden weiterhin akzeptiert.',
      'Beim Wiederholen siehst du, wie viele Karten übrig sind. Ausschalten kannst du das unter Einstellungen › Tägliches Lernen.',
      'Schließt du ein Wort, das du geändert hast, fragt die App, ob sie speichern soll. Zum Entfernen von Wörtern, Ersetzen deiner Daten und Neuanfangen gibt es jetzt eine rote Schaltfläche, und die Eingabetaste bricht ab.',
      'Die Einführung ist kürzer und klarer, und der Tab „Wörter“ bietet eine Wörterbuchsuche und Möglichkeiten zum Einstieg, wenn du noch keine Wörter hast.',
      'Korrekturen: Doppeltes Tippen am Ende einer Lektion zählt das Wort nicht mehr zweimal, und neue Wörter nach dem Wiederholen gehen nicht mehr von selbst über dein Tagesziel hinaus.',
    ],
  },
  {
    id: '2026-12-31-2',
    items: ['39 words that are also nouns now say so beside their meaning, such as 支持, 解釋 and 研究, which were labeled only as verbs.'],
    it: ['39 parole che sono anche nomi ora lo indicano accanto al significato, come 支持, 解釋 e 研究, che erano segnate solo come verbi.'],
    de: ['Bei 39 Wörtern, die auch Nomen sind, steht das jetzt neben der Bedeutung, zum Beispiel bei 支持, 解釋 und 研究, die nur als Verben gekennzeichnet waren.'],
  },
  {
    id: '2026-12-31',
    items: [
      'About 3,000 more words on the HSK and TOCFL lists are now spoken in the voice of 查荣, put together from recorded syllables. Far fewer words change from one voice to another halfway.',
      'Some words that had no recording can now be heard, such as 盒子 and 喜劇.',
    ],
    it: [
      'Circa 3.000 parole in più delle liste HSK e TOCFL si sentono ora con la voce di 查荣, composte da sillabe registrate. Molte meno parole cambiano voce a metà.',
      'Alcune parole che non avevano una registrazione ora si possono ascoltare, come 盒子 e 喜劇.',
    ],
    de: [
      'Rund 3.000 weitere Wörter der HSK- und TOCFL-Listen sind jetzt in der Stimme von 查荣 zu hören, zusammengesetzt aus aufgenommenen Silben. Viel weniger Wörter wechseln mittendrin die Stimme.',
      'Einige Wörter ohne Aufnahme sind jetzt zu hören, zum Beispiel 盒子 und 喜劇.',
    ],
  },
  {
    id: '2026-12-28-2',
    toldBy: 'newHskDecks',
    items: [
      'The HSK 3.0 decks now follow the syllabus of November 2025, which the new test goes by. In levels 1 to 6 most words are at another level than before, and level 1 is down from 509 words to 300. You find them under "Ready-made decks".',
      'Nothing you have learned is lost: a word you know already counts in the new decks. Decks you added from the earlier HSK 3.0 list stay as they are, now with "2021" in their name.',
    ],
    it: [
      'I mazzi HSK 3.0 seguono ora il programma di novembre 2025, su cui si basa il nuovo esame. Nei livelli da 1 a 6 la maggior parte delle parole è a un livello diverso da prima, e il livello 1 passa da 509 parole a 300. Li trovi in «Mazzi pronti».',
      'Non perdi nulla di ciò che hai imparato: una parola che conosci conta già nei nuovi mazzi. I mazzi aggiunti dalla lista HSK 3.0 precedente restano come sono, ora con «2021» nel nome.',
    ],
    de: [
      'Die Stapel zu HSK 3.0 folgen jetzt dem Lehrplan vom November 2025, nach dem sich die neue Prüfung richtet. In den Stufen 1 bis 6 stehen die meisten Wörter auf einer anderen Stufe als bisher, und Stufe 1 hat statt 509 Wörtern nur noch 300. Du findest sie unter „Fertige Stapel“.',
      'Von dem, was du gelernt hast, geht nichts verloren: Ein Wort, das du schon kennst, zählt auch in den neuen Stapeln. Stapel aus der früheren HSK-3.0-Liste bleiben, wie sie sind, jetzt mit „2021“ im Namen.',
    ],
  },
  {
    id: '2026-12-28',
    items: [
      'More than 1,000 words and their example sentences, most of them from HSK 1 to 3, are now spoken by 查荣, a native speaker from Inner Mongolia, along with 147 more syllables. Tap the loudspeaker beside an example sentence to hear it.',
    ],
    it: [
      'Più di 1.000 parole con le loro frasi d\'esempio, quasi tutte dei livelli HSK da 1 a 3, sono ora lette da 查荣, madrelingua della Mongolia Interna, insieme ad altre 147 sillabe. Tocca l\'altoparlante accanto a una frase d\'esempio per ascoltarla.',
    ],
    de: [
      'Über 1.000 Wörter und ihre Beispielsätze, die meisten aus HSK 1 bis 3, werden jetzt von 查荣 gesprochen, einer Person aus der Inneren Mongolei mit Chinesisch als Muttersprache, dazu 147 weitere Silben. Tippe auf den Lautsprecher neben einem Beispielsatz, um ihn zu hören.',
    ],
  },
  {
    id: '2026-12-27',
    items: [
      'Syncing and combining backups are more reliable: a review can no longer go missing when the connection drops at the wrong moment, removed words stay removed, and corrected words are no longer doubled or lost.',
      'A quick double tap counts once: "I know this word" and "I can read this" no longer save their reviews twice, and adding a deck no longer makes two.',
      'With the app open in two tabs, an answer in one no longer undoes the answer in the other. If an answer can\'t be saved, you can now grade it again.',
      'A damaged backup, Anki or Skritter file is now refused with a clear reason.',
    ],
    it: [
      'La sincronizzazione e l\'unione dei backup sono più affidabili: un ripasso non va più perso se la connessione cade nel momento sbagliato, le parole rimosse restano rimosse e quelle corrette non vengono più raddoppiate o perse.',
      'Un doppio tocco veloce conta una volta sola: "La conosco già" e "So leggerla" non salvano più i ripassi due volte, e aggiungendo un mazzo non se ne creano più due.',
      'Con l\'app aperta in due schede del browser, una risposta in una non annulla più quella data nell\'altra. Se una risposta non può essere salvata, ora puoi valutarla di nuovo.',
      'Un file di backup, Anki o Skritter danneggiato ora viene rifiutato con una spiegazione chiara.',
    ],
    de: [
      'Das Synchronisieren und das Zusammenführen von Sicherungen sind zuverlässiger: Eine Wiederholung geht nicht mehr verloren, wenn die Verbindung im falschen Moment abbricht, entfernte Wörter bleiben entfernt, und korrigierte Wörter werden nicht mehr verdoppelt oder verloren.',
      'Schnelles doppeltes Tippen zählt einmal: „Kenne ich schon“ und „Kann ich lesen“ speichern ihre Wiederholungen nicht mehr doppelt, und beim Hinzufügen eines Stapels entstehen nicht mehr zwei.',
      'Ist die App in zwei Browser-Tabs offen, macht eine Antwort in dem einen die Antwort im anderen nicht mehr rückgängig. Kann eine Antwort nicht gespeichert werden, kannst du sie jetzt noch einmal bewerten.',
      'Eine beschädigte Sicherung, Anki- oder Skritter-Datei wird jetzt mit einer klaren Begründung abgelehnt.',
    ],
  },
  {
    id: '2026-12-26',
    items: [
      'Writing: 寬 and a few others like it now accept 艹 in three strokes, and 20 characters, such as 兜, 髓 and 翰, are taught in the standard stroke order.',
      'A meaning no longer gives away the reading on a card that asks for it, as it did for 垃圾.',
      'Two syllables that sounded cut off, yán (延) and shuā (刷), now use other recordings.',
      'Nine HSK words are written in Taiwan\'s form in traditional, such as 算帳 and 豔麗, also where you have added them already.',
      'Fixes: the Progress tab keeps up while it is open, and the button for learning 简体字 or 繁體字 forms no longer shows where there is nothing to learn.',
    ],
    it: [
      'Scrittura: 寬 e alcuni caratteri simili ora accettano 艹 in tre tratti, e 20 caratteri, come 兜, 髓 e 翰, si insegnano nell\'ordine dei tratti standard.',
      'Il significato non svela più la lettura su una carta che la chiede, come succedeva con 垃圾.',
      'Due sillabe che sembravano tagliate, yán (延) e shuā (刷), ora usano altre registrazioni.',
      'Nove parole HSK in tradizionale si scrivono nella forma di Taiwan, come 算帳 e 豔麗, anche se le hai già aggiunte.',
      'Correzioni: la scheda Progressi si aggiorna mentre è aperta, e il pulsante per imparare le forme 简体字 o 繁體字 non compare più dove non c\'è nulla da imparare.',
    ],
    de: [
      'Schreiben: 寬 und einige ähnliche Zeichen akzeptieren 艹 jetzt in drei Strichen, und 20 Zeichen, etwa 兜, 髓 und 翰, werden in der Standard-Strichfolge gelehrt.',
      'Die Bedeutung verrät die Lesung nicht mehr auf einer Karte, die danach fragt, wie es bei 垃圾 der Fall war.',
      'Zwei Silben, die abgeschnitten klangen, yán (延) und shuā (刷), nutzen jetzt andere Aufnahmen.',
      'Neun HSK-Wörter stehen im traditionellen Chinesisch in der Form, die in Taiwan üblich ist, etwa 算帳 und 豔麗, auch wenn du sie schon hinzugefügt hast.',
      'Korrekturen: Der Tab „Fortschritt“ bleibt aktuell, während er offen ist, und die Schaltfläche zum Lernen der 简体字- oder 繁體字-Formen erscheint nicht mehr, wo es nichts zu lernen gibt.',
    ],
  },
  {
    id: '2026-12-25',
    items: [
      'Words now show their part of speech, such as "noun" or "verb": with the meaning on cards, and on the word\'s page. A Meaning card shows it with the answer. Turn it off in Settings › Chinese.',
      'Fix: if importing a backup fails, the app now tells you why and whether anything was changed, instead of freezing.',
    ],
    it: [
      'Le parole ora mostrano la parte del discorso, come "nome" o "verbo": con il significato sulle carte, e nella pagina della parola. Una carta Significato la mostra con la risposta. Disattivala in Impostazioni › Cinese.',
      'Correzione: se l\'importazione di un backup non riesce, l\'app ora ti dice perché e se qualcosa è cambiato, invece di bloccarsi.',
    ],
    de: [
      'Wörter zeigen jetzt ihre Wortart, etwa „Nomen“ oder „Verb“: bei der Bedeutung auf Karten und auf der Seite des Worts. Eine Bedeutungskarte zeigt sie mit der Antwort. Ausschalten kannst du das unter Einstellungen › Chinesisch.',
      'Korrektur: Wenn der Import einer Sicherung fehlschlägt, sagt dir die App jetzt, warum und ob etwas geändert wurde, statt einzufrieren.',
    ],
  },
  {
    id: '2026-12-21',
    items: [
      'Review from the keyboard: on a Meaning or Pinyin card, Enter or Space shows the answer and goes on, and 1 to 4 grade it as before.',
      'Easier with a screen reader: every pop-up, the writing area and each study screen now has a name. Settings opens on its first choice, and closing a pop-up opened from ☰ brings you back to ☰.',
      'Word pages fit better: long example sentences keep clear of the ✕ and never start a line with punctuation, long names wrap, and a very long meaning is cut short with "Show all".',
      'Fixes: words with Latin letters show their pinyin right (AA制 is AAzhì); in zhuyin, the "Characters" rows on a word\'s page show zhuyin too, and punctuation in sentences sits right; Free practice says when a character has no stroke data, so it can\'t be written.',
    ],
    it: [
      'Ripasso da tastiera: su una carta Significato o Pinyin, Invio o Spazio mostrano la risposta e vanno avanti, e da 1 a 4 la valuti come prima.',
      'Più facile con un lettore di schermo: ogni pop-up, l\'area di scrittura e ogni schermata di studio ora hanno un nome. Le Impostazioni si aprono sulla prima scelta, e chiudendo un pop-up aperto da ☰ torni a ☰.',
      'Le pagine delle parole stanno meglio: le frasi d\'esempio lunghe non finiscono sotto la ✕ e nessuna riga inizia con la punteggiatura, i nomi lunghi vanno a capo, e un significato molto lungo si accorcia con «Mostra tutto».',
      'Correzioni: le parole con lettere latine mostrano il pinyin giusto (AA制 è AAzhì); in zhuyin, le righe «Caratteri» nella pagina di una parola sono anch\'esse in zhuyin, e la punteggiatura nelle frasi è al suo posto; Esercizio libero dice quando un carattere non ha dati sui tratti e quindi non si può scrivere.',
    ],
    de: [
      'Wiederholen per Tastatur: Bei einer Bedeutungs- oder Pinyin-Karte zeigen Eingabe oder Leertaste die Antwort und gehen weiter, mit 1 bis 4 bewertest du wie bisher.',
      'Einfacher mit einem Screenreader: Jedes Pop-up, das Schreibfeld und jeder Lernbildschirm haben jetzt einen Namen. Die Einstellungen öffnen bei der ersten Auswahl, und wenn du ein Pop-up schließt, das du über ☰ geöffnet hast, bist du wieder bei ☰.',
      'Wortseiten passen besser: Lange Beispielsätze bleiben frei vom ✕ und keine Zeile beginnt mit einem Satzzeichen, lange Namen werden umbrochen, und eine sehr lange Bedeutung wird mit „Alles zeigen“ gekürzt.',
      'Korrekturen: Wörter mit lateinischen Buchstaben zeigen das richtige Pinyin (AA制 ist AAzhì); in Zhuyin stehen auch die Zeilen unter „Zeichen“ auf der Seite eines Wortes in Zhuyin, und die Satzzeichen in Sätzen sitzen richtig; Freies Üben sagt, wenn ein Zeichen keine Strichdaten hat und daher nicht geschrieben werden kann.',
    ],
  },
  {
    id: '2026-12-19',
    items: [
      'Traditional 晒 (shài, to dry in the sun) is now written 曬, the usual form in Taiwan, also in words already added from a TOCFL deck.',
      'Basics of Chinese: the step counter is shown in your language.',
    ],
    it: [
      'In tradizionale 晒 (shài, asciugare al sole) ora si scrive 曬, la forma più comune a Taiwan, anche nelle parole già aggiunte da un mazzo TOCFL.',
      'Basi del cinese: il contatore dei passi è nella tua lingua.',
    ],
    de: [
      'Im traditionellen Chinesisch wird 晒 (shài, in der Sonne trocknen) jetzt 曬 geschrieben, die übliche Form in Taiwan, auch in Wörtern, die schon aus einem TOCFL-Stapel hinzugefügt wurden.',
      'Grundlagen des Chinesischen: Der Schrittzähler steht in deiner Sprache, und die Hinweise auf Deutsch klingen natürlicher.',
    ],
  },
  {
    id: '2026-12-15',
    items: [
      'Cards you miss now come back later in the same sitting, about ten minutes on, until you get them right.',
      'A daily limit on writing leeches: once you have missed 10 in a day, the other writing leeches wait until your other cards are done and aren\'t traced. Tone, meaning and pinyin leeches don\'t count toward it. Change the number or turn it off in Settings › Daily study.',
      'Tracing a leech now ends with writing the characters once from memory; after "Show outline", you write it again.',
      'Write your own way to remember a word or character: tap ✎ beside its tip while tracing, or on the word\'s page. Yours is shown in place of the AI one.',
      'Words › Leeches lists the characters you miss in several words, to practice in a round of their own; "I know 學" leaves one out.',
      'New recordings by 查荣, a native speaker from Inner Mongolia: the 43 syllables that sounded glitchy, 75 HSK words, and 74 example sentences, played from a loudspeaker beside the sentence. More of her recordings are on the way.',
      'When you learn a word, its example sentence is now added by default; a pop-up explains the first one. Turn it off in Settings › Chinese.',
      'Fix: Skritter import keeps Taiwan forms (下面, not 下麵).',
      'Fix: learning notes no longer mix up words written alike in simplified.',
    ],
    it: [
      'Le carte che sbagli ora tornano più avanti nella stessa sessione, dopo una decina di minuti, finché non le azzecchi.',
      'Un limite giornaliero per le sanguisughe di scrittura: dopo che ne hai sbagliate 10 in un giorno, le altre sanguisughe di scrittura aspettano che tu abbia finito le altre carte e non vengono ricalcate. Le sanguisughe di toni, significato e pinyin non contano. Cambia il numero o disattivalo in Impostazioni › Studio quotidiano.',
      'Ricalcare una sanguisuga ora finisce scrivendo i caratteri una volta a memoria; dopo «Contorno», lo riscrivi.',
      'Scrivi il tuo modo di ricordare una parola o un carattere: tocca ✎ accanto al suo consiglio mentre ricalchi, o nella pagina della parola. Il tuo appare al posto di quello dell\'IA.',
      'Parole › Sanguisughe elenca i caratteri che sbagli in più parole, da esercitare in un giro a parte; «Conosco 學» ne toglie uno.',
      'Nuove registrazioni di 查荣, madrelingua della Mongolia Interna: le 43 sillabe che suonavano a scatti, 75 parole HSK e 74 frasi d\'esempio, da ascoltare con l\'altoparlante accanto alla frase. Altre sue registrazioni sono in arrivo.',
      'Quando impari una parola, ora la sua frase d\'esempio viene aggiunta in automatico; un pop-up spiega la prima. Disattivalo in Impostazioni › Cinese.',
      'Correzione: l\'importazione da Skritter mantiene le forme di Taiwan (下面, non 下麵).',
      'Correzione: le note di studio non confondono più parole scritte uguali in semplificato.',
    ],
    de: [
      'Karten, die du verpasst, kommen jetzt in derselben Sitzung wieder, nach etwa zehn Minuten, bis du sie richtig hast.',
      'Ein Tageslimit für Problemkarten beim Schreiben: Hast du an einem Tag 10 verpasst, warten die anderen Problemkarten beim Schreiben, bis deine übrigen Karten erledigt sind, und werden nicht nachgefahren. Problemkarten zu Ton, Bedeutung und Pinyin zählen nicht mit. Die Zahl änderst oder das Limit ausschaltest du unter Einstellungen › Tägliches Lernen.',
      'Eine Problemkarte nachfahren endet jetzt damit, die Zeichen einmal auswendig zu schreiben; nach „Umriss“ schreibst du es noch einmal.',
      'Schreib deine eigene Eselsbrücke für ein Wort oder Zeichen: Tippe beim Nachfahren auf ✎ neben dem Tipp oder auf der Seite des Wortes. Deine wird statt der KI-Eselsbrücke gezeigt.',
      'Wörter › Problemkarten listet die Zeichen, die dir in mehreren Wörtern entgleiten, zum Üben in einer eigenen Runde; „Ich kann 學“ nimmt eines heraus.',
      'Neue Aufnahmen von 查荣, Muttersprachlerin aus der Inneren Mongolei: die 43 Silben, die abgehackt klangen, 75 HSK-Wörter und 74 Beispielsätze, abzuspielen über den Lautsprecher neben dem Satz. Weitere Aufnahmen von ihr folgen.',
      'Lernst du ein Wort, kommt sein Beispielsatz jetzt von selbst dazu; ein Pop-up erklärt den ersten. Ausschalten unter Einstellungen › Chinesisch.',
      'Behoben: Der Skritter-Import behält die Formen aus Taiwan (下面, nicht 下麵).',
      'Behoben: Lernnotizen verwechseln keine Wörter mehr, die vereinfacht gleich geschrieben werden.',
    ],
  },
  {
    id: '2026-12-10',
    items: [
      'A word\'s page now lists its measure words ("Measure words: 個 gè · 位 wèi"), and a meaning card shows up to two after you answer. Tap one to look it up.',
      'Under each character on a word\'s page you\'ll find other words it\'s used in, and "All words with 大" opens the full list. At the end of the page, a line says where its content comes from.',
      'More Chinese can be tapped to look it up: a card tip\'s example sentence, a word\'s meanings and tips, and the Chinese above the writing area in Review. A sentence\'s reading card underlines the word it\'s for.',
      'Tracing a leech: "I know 大" stops a character you know from being traced again, in every word.',
      'Back now steps back through the word pages you opened, and many buttons and settings have clearer names.',
      'A few more recordings that sounded cut off, such as 鳥 (niǎo), are replaced with clean ones. The tone card\'s status line no longer runs off the screen.',
      'The Italian and German interfaces read more naturally: about a hundred texts reworded, and German now says "vereinfacht" and "traditionell" everywhere.',
    ],
    it: [
      'La pagina di una parola ora elenca i suoi classificatori («Classificatori: 個 gè · 位 wèi»), e una carta di significato ne mostra fino a due dopo la risposta. Toccane uno per cercarlo.',
      'Sotto ogni carattere nella pagina di una parola trovi altre parole in cui compare, e «Tutte le parole con 大» apre l\'elenco completo. In fondo alla pagina, una riga dice da dove viene il contenuto.',
      'Si può toccare più cinese per cercarlo: la frase d\'esempio nel consiglio di una carta, i significati e i consigli di una parola, e il cinese sopra l\'area di scrittura nel Ripasso. La carta di lettura di una frase sottolinea la parola a cui si riferisce.',
      'Ricalcare una sanguisuga: «Conosco 大» fa sì che un carattere che conosci non venga più ricalcato, in nessuna parola.',
      'Indietro ora ripercorre le pagine delle parole che hai aperto, e molti pulsanti e impostazioni hanno nomi più chiari.',
      'Alcune altre registrazioni che suonavano troncate, come 鳥 (niǎo), sono sostituite da registrazioni pulite. La riga di stato della carta dei toni non esce più dallo schermo.',
      'Le interfacce in italiano e in tedesco suonano più naturali: circa cento testi riformulati.',
    ],
    de: [
      'Die Seite eines Wortes nennt jetzt seine Zählwörter („Zählwörter: 個 gè · 位 wèi“), und eine Bedeutungskarte zeigt nach der Antwort bis zu zwei davon. Tippe auf eines, um es nachzuschlagen.',
      'Unter jedem Zeichen auf der Seite eines Wortes stehen andere Wörter, in denen es vorkommt, und „Alle Wörter mit 大“ öffnet die ganze Liste. Am Ende der Seite sagt eine Zeile, woher ihr Inhalt stammt.',
      'Mehr Chinesisch lässt sich zum Nachschlagen antippen: der Beispielsatz im Tipp einer Karte, die Bedeutungen und Tipps eines Wortes und das Chinesisch über dem Schreibfeld beim Wiederholen. Die Lesekarte eines Satzes unterstreicht das Wort, um das es geht.',
      'Eine Problemkarte nachfahren: „大 kann ich“ sorgt dafür, dass ein Zeichen, das du kannst, in keinem Wort mehr nachgefahren wird.',
      'Zurück geht jetzt durch die Wortseiten, die du geöffnet hast, und viele Schaltflächen und Einstellungen haben klarere Namen.',
      'Ein paar weitere Aufnahmen, die abgehackt klangen, etwa 鳥 (niǎo), sind durch saubere ersetzt. Die Statuszeile der Tonkarte läuft nicht mehr über den Bildschirmrand.',
      'Die italienische und die deutsche Oberfläche klingen natürlicher: rund hundert Texte neu formuliert, und es heißt jetzt überall „vereinfacht“ und „traditionell“.',
    ],
  },
  {
    id: '2026-12-05-2',
    items: [
      'The recording of the second tone (má) in "Basics of Chinese" no longer sounds glitchy; you hear the same clean recording wherever a word uses that syllable.',
    ],
    it: [
      'La registrazione del secondo tono (má) in «Basi del cinese» non suona più a scatti; senti la stessa registrazione pulita ovunque una parola usi quella sillaba.',
    ],
    de: [
      'Die Aufnahme des zweiten Tons (má) in „Grundlagen des Chinesischen“ klingt nicht mehr abgehackt; dieselbe saubere Aufnahme hörst du überall, wo ein Wort diese Silbe hat.',
    ],
  },
  {
    id: '2026-12-05',
    items: [
      'A word\'s page now has "How to remember it" for many words of two or more characters: what each character means in this word, and a short picture tying them to the word\'s meaning.',
      'Each character\'s meaning beside a word is now the one it has in that word: 明天 shows "next · day", where it used to show "bright · sky".',
    ],
    it: [
      'La pagina di una parola ora ha «Come ricordarlo» per molte parole di due o più caratteri: cosa vuol dire ciascun carattere in questa parola, e una breve immagine che li lega al significato della parola.',
      'Il significato di ciascun carattere accanto a una parola è ora quello che ha in quella parola: 明天 mostra «next · day», dove prima mostrava «bright · sky».',
    ],
    de: [
      'Die Seite eines Wortes hat jetzt „So merkst du es dir“ für viele Wörter aus zwei oder mehr Zeichen: was jedes Zeichen in diesem Wort bedeutet, und ein kurzes Bild, das sie mit der Bedeutung des Wortes verbindet.',
      'Die Bedeutung jedes Zeichens neben einem Wort ist jetzt die, die es in diesem Wort hat: 明天 zeigt „next · day“, wo früher „bright · sky“ stand.',
    ],
  },
  {
    id: '2026-12-04',
    items: [
      'The Words tab now says why each writing leech keeps slipping: one character, its characters, or the word itself, when you write its characters well in other words.',
      'In Review, a leech that slips as a whole word shows the word\'s meaning, then what each of its characters means in this word, and for many words a tip for remembering which characters make it up.',
      'Grading: the short 丨 of 木 in 相 is judged as kindly as the other strokes, and the ノ in 獻 no longer has to be written upward.',
      'The app is quicker: the next card comes sooner after a grade, and the Progress tab opens much faster.',
      'Replacing everything with a backup no longer stays at "Saving: 19 of 19" in some browsers, and "Cards in" on the Add form no longer changes characters you typed.',
    ],
    it: [
      'La scheda Parole ora dice perché ogni sanguisuga di scrittura continua a sfuggire: un carattere, i suoi caratteri, o la parola stessa, quando scrivi bene i suoi caratteri in altre parole.',
      'Nel Ripasso, una sanguisuga che sfugge come parola intera mostra il significato della parola, poi cosa vuol dire ciascun carattere in questa parola, e per molte parole un consiglio per ricordare quali caratteri la formano.',
      'Valutazione: il breve 丨 di 木 in 相 è giudicato con la stessa indulgenza degli altri tratti, e la ノ di 獻 non va più scritta verso l\'alto.',
      'L\'app è più veloce: la carta successiva arriva prima dopo un voto, e la scheda Progressi si apre molto più in fretta.',
      'Sostituire tutto con un backup non si ferma più a «Salvataggio: 19 di 19» in alcuni browser, e «Carte in» nel modulo per aggiungere non cambia più i caratteri che hai scritto.',
    ],
    de: [
      'Der Reiter Wörter sagt jetzt, warum jede Problemkarte beim Schreiben immer wieder entgleitet: ein Zeichen, seine Zeichen oder das Wort selbst, wenn du seine Zeichen in anderen Wörtern gut schreibst.',
      'Beim Wiederholen zeigt eine Problemkarte, die als ganzes Wort entgleitet, die Bedeutung des Wortes, dann was jedes seiner Zeichen in diesem Wort bedeutet, und bei vielen Wörtern einen Tipp, wie man sich merkt, welche Zeichen es bilden.',
      'Bewertung: Der kurze 丨 von 木 in 相 wird so nachsichtig bewertet wie die anderen Striche, und der ノ in 獻 muss nicht mehr nach oben geschrieben werden.',
      'Die App ist schneller: Die nächste Karte kommt nach einer Bewertung früher, und der Reiter Fortschritt öffnet sich viel schneller.',
      'Alles durch eine Sicherung ersetzen bleibt in manchen Browsern nicht mehr bei „Speichern: 19 von 19“ stehen, und „Karten in“ im Formular zum Hinzufügen ändert keine selbst getippten Zeichen mehr.',
    ],
  },
  {
    id: '2026-12-02',
    items: [
      'Leeches can be tamed: get one right a week or more after you last forgot it, and it says "Tamed ✓" and leaves the list of leeches. The Words tab says how many you tamed lately.',
      'When you miss a character of a writing leech, you trace it once before grading, with what the character means and a way to remember it. "I wrote 大 right" is there if it was only judged missed. You can turn tracing off in Settings › Daily study.',
      'A tone leech answered with the same wrong tone as last time now says so, and a wrong tone names its whole syllable: "Not jià".',
      'Once a word is written in Review, the arrows show each character as you wrote it, with the grades still there. "Practice again" writes it again.',
    ],
    it: [
      'Le sanguisughe si possono domare: rispondi bene a una settimana o più da quando l\'hai dimenticata l\'ultima volta, e dice «Domata ✓» e lascia la lista delle sanguisughe. La scheda Parole dice quante ne hai domate di recente.',
      'Quando sbagli un carattere di una sanguisuga di scrittura, lo ricalchi una volta prima di dare il voto, con il significato del carattere e un modo per ricordarlo. «Ho scritto bene 大» c\'è se era solo giudicato sbagliato. Puoi disattivare il ricalco in Impostazioni › Studio quotidiano.',
      'Una sanguisuga di toni con lo stesso tono sbagliato dell\'ultima volta ora te lo dice, e un tono sbagliato nomina l\'intera sillaba: «Non jià».',
      'Una volta scritta una parola nel Ripasso, le frecce mostrano ogni carattere come l\'hai scritto, con i voti ancora lì. «Esercitati ancora» lo fa riscrivere.',
    ],
    de: [
      'Problemkarten lassen sich zähmen: Beantworte eine richtig, eine Woche oder mehr nachdem du sie zuletzt vergessen hast, und sie zeigt „Gezähmt ✓“ und verlässt die Liste der Problemkarten. Der Reiter Wörter sagt, wie viele du zuletzt gezähmt hast.',
      'Verfehlst du ein Zeichen einer Problemkarte beim Schreiben, fährst du es vor dem Bewerten einmal nach, mit der Bedeutung des Zeichens und einer Eselsbrücke. „大 habe ich richtig geschrieben“ ist da, falls es nur als verfehlt gewertet wurde. Das Nachfahren lässt sich unter Einstellungen › Tägliches Lernen ausschalten.',
      'Eine Problemkarte für Töne, beantwortet mit demselben falschen Ton wie beim letzten Mal, sagt das jetzt, und ein falscher Ton nennt die ganze Silbe: „Nicht jià“.',
      'Ist ein Wort beim Wiederholen geschrieben, zeigen die Pfeile jedes Zeichen so, wie du es geschrieben hast, die Bewertungen bleiben da. „Noch mal üben“ lässt es neu schreiben.',
    ],
  },
  {
    id: '2026-11-23',
    items: [
      'In Learn, "I know this word" can be undone: tap Undo on the line that shows for a few seconds, and the word comes back where it was.',
      'In Learn, "About this word" now sits at the card\'s bottom left at every step, away from "I know this word".',
      '及 and the characters with it (級, 吸 and others) accept its right side written in one stroke, before or after the ノ.',
    ],
    it: [
      'In Impara, «La conosco già» si può annullare: tocca Annulla sulla riga che appare per qualche secondo, e la parola torna dov\'era.',
      'In Impara, «Info su questa parola» ora sta in basso a sinistra della scheda a ogni passaggio, lontano da «La conosco già».',
      '及 e i caratteri che lo contengono (級, 吸 e altri) accettano la sua parte destra scritta in un solo tratto, prima o dopo la ノ.',
    ],
    de: [
      'In „Lernen“ lässt sich „Kenne ich schon“ rückgängig machen: Tippe auf „Rückgängig“ in der Zeile, die ein paar Sekunden erscheint, und das Wort kommt zurück, wo es war.',
      'In „Lernen“ steht „Über dieses Wort“ jetzt bei jedem Schritt unten links auf der Karte, weg von „Kenne ich schon“.',
      '及 und die Zeichen mit ihm (級, 吸 und andere) nehmen seine rechte Seite in einem Strich an, vor oder nach dem ノ.',
    ],
  },
  {
    id: '2026-11-22',
    items: [
      'A list can now hold sentences beside words: a line with a sentence\'s punctuation (。 or ？) is a sentence, with its pinyin or zhuyin, its meaning and a word to fill in if you like. "Add a list of sentences" under A sentence takes you there.',
      'Sentences from a list, or added on a deck\'s page, now wait in Learn like words, in the list\'s order, after the word in their gap. Their lesson: a first look, reading it, then writing the missing word.',
      'Sentences in a deck\'s list and in the list\'s preview now sit one line under another, easy to read.',
    ],
    it: [
      'Una lista ora può contenere frasi accanto alle parole: una riga con la punteggiatura di una frase (。 o ？) è una frase, con il suo pinyin o zhuyin, il suo significato e, se vuoi, una parola da completare. «Aggiungi una lista di frasi» sotto Una frase ti porta lì.',
      'Le frasi di una lista, o aggiunte nella pagina di un mazzo, ora aspettano in Impara come le parole, nell\'ordine della lista, dopo la parola del loro spazio vuoto. La loro lezione: un primo sguardo, leggerla, poi scrivere la parola che manca.',
      'Le frasi nella lista di un mazzo e nell\'anteprima della lista ora stanno una riga sotto l\'altra, facili da leggere.',
    ],
    de: [
      'Eine Liste kann jetzt Sätze neben Wörtern enthalten: Eine Zeile mit den Satzzeichen eines Satzes (。 oder ？) ist ein Satz, mit seinem Pinyin oder Zhuyin, seiner Bedeutung und, wenn du willst, einem Wort zum Ergänzen. „Eine Liste von Sätzen hinzufügen“ unter Ein Satz führt dorthin.',
      'Sätze aus einer Liste oder auf der Seite eines Stapels hinzugefügt warten jetzt in „Lernen“ wie Wörter, in der Reihenfolge der Liste, nach dem Wort in ihrer Lücke. Ihre Lektion: ein erster Blick, ihn lesen, dann das fehlende Wort schreiben.',
      'Sätze in der Wortliste eines Stapels und in der Vorschau der Liste stehen jetzt Zeile für Zeile untereinander, gut zu lesen.',
    ],
  },
  {
    id: '2026-11-21',
    items: [
      'Setting up sync on a new device is quicker: catching up on your latest changes after the download takes a fraction of the time it did.',
      'While syncing, the line now says each step to the end, with a turning circle, so you can see it is still working.',
      'Tips you have already seen stay seen on all your devices: starting on a new device no longer brings them all back on the others.',
    ],
    it: [
      'Attivare la sincronizzazione su un nuovo dispositivo è più veloce: dopo il download, recuperare le tue ultime modifiche richiede una frazione del tempo di prima.',
      'Durante la sincronizzazione, la riga dice ogni passaggio fino alla fine, con un cerchio che gira, così vedi che sta ancora lavorando.',
      'I consigli che hai già visto restano visti su tutti i tuoi dispositivi: iniziare su un nuovo dispositivo non li fa più ricomparire tutti sugli altri.',
    ],
    de: [
      'Die Synchronisierung auf einem neuen Gerät einzurichten geht schneller: Das Übernehmen deiner neuesten Änderungen nach dem Herunterladen dauert nur noch einen Bruchteil der Zeit.',
      'Während der Synchronisierung nennt die Zeile jetzt jeden Schritt bis zum Ende, mit einem drehenden Kreis, damit du siehst, dass es noch arbeitet.',
      'Tipps, die du schon gesehen hast, bleiben auf allen deinen Geräten gesehen: Der Start auf einem neuen Gerät bringt sie auf den anderen nicht mehr alle zurück.',
    ],
  },
  {
    id: '2026-11-20-4',
    items: [
      'Learning the other script\'s forms is more accurate: a card no longer says a part changes "in every character" when it doesn\'t. 畫 → 画 is now taught as a whole character, not as "聿 becomes 一".',
      'A change found in only some characters, or in this one only, now says so, checked separately for learners of traditional and of simplified.',
      'On a sentence card, a word that appears twice in the sentence is now a gap both times (聞 in its example sentence).',
    ],
    it: [
      'Imparare le forme dell\'altra scrittura è più preciso: una carta non dice più che una parte cambia «in ogni carattere» quando non è vero. 畫 → 画 ora si impara come carattere intero, non come «聿 diventa 一».',
      'Un cambiamento presente solo in alcuni caratteri, o solo in questo, ora lo dice, verificato a parte per chi studia il tradizionale e per chi studia il semplificato.',
      'In una carta di frase, una parola che compare due volte nella frase ora è uno spazio vuoto tutte e due le volte (聞 nella sua frase di esempio).',
    ],
    de: [
      'Das Lernen der Formen der anderen Schrift ist genauer: Eine Karte sagt nicht mehr, ein Teil ändere sich „in jedem Zeichen“, wenn das nicht stimmt. 畫 → 画 wird jetzt als ganzes Zeichen gelernt, nicht als „聿 wird zu 一“.',
      'Eine Änderung, die es nur in manchen Zeichen oder nur in diesem gibt, sagt das jetzt, getrennt geprüft für Lernende der traditionellen und der vereinfachten Schrift.',
      'Auf einer Satzkarte ist ein Wort, das zweimal im Satz vorkommt, jetzt beide Male eine Lücke (聞 in seinem Beispielsatz).',
    ],
  },
  {
    id: '2026-11-20-3',
    items: [
      'The learning tips for the last 235 words of TOCFL level 4 have been rewritten and checked, so every word now has a checked tip.',
      'Every radical has a new tip too: where it sits in a character, what it hints at, with characters you will meet, and which look-alikes to tell it from (冫 and 氵, 礻 and 衤).',
    ],
    it: [
      'I consigli di studio delle ultime 235 parole del livello 4 del TOCFL sono stati riscritti e controllati: ora ogni parola ha un consiglio controllato.',
      'Anche ogni radicale ha un nuovo consiglio: dove si trova nel carattere, che cosa suggerisce, con caratteri che incontrerai, e da quali radicali simili distinguerlo (冫 e 氵, 礻 e 衤).',
    ],
    de: [
      'Die Lerntipps für die letzten 235 Wörter der TOCFL-Stufe 4 wurden neu geschrieben und geprüft: Jetzt hat jedes Wort einen geprüften Tipp.',
      'Auch jedes Radikal hat einen neuen Tipp: wo es im Zeichen steht, worauf es hinweist, mit Zeichen, denen du begegnen wirst, und von welchen ähnlichen Radikalen man es unterscheidet (冫 und 氵, 礻 und 衤).',
    ],
  },
  {
    id: '2026-11-20-2',
    items: [
      'Learning tips for 400 more words of TOCFL level 4 have been rewritten and checked, and a few now say how a word is read in Taiwan (頗 is pǒ there).',
      'Tap the AI box beside "Learning tips" and it now says plainly what was checked, and how.',
    ],
    it: [
      'I consigli di studio di altre 400 parole del livello 4 del TOCFL sono stati riscritti e controllati, e alcuni ora dicono come si legge una parola a Taiwan (頗 lì si legge pǒ).',
      'Tocca il riquadro IA accanto a «Consigli di studio»: ora dice chiaramente che cosa è stato controllato, e come.',
    ],
    de: [
      'Die Lerntipps für 400 weitere Wörter der TOCFL-Stufe 4 wurden neu geschrieben und geprüft, und einige sagen jetzt, wie ein Wort in Taiwan gelesen wird (頗 dort pǒ).',
      'Tippe auf das KI-Kästchen neben „Lerntipps“: Es sagt jetzt klar, was geprüft wurde und wie.',
    ],
  },
  {
    id: '2026-11-20',
    items: [
      'When you add a word in one script only, the other script now gets the form Taiwan uses: 岁 gives 歲 (not the rare 嵗), 里 gives 裡, and 账户 gives 帳戶.',
    ],
    it: [
      "Quando aggiungi una parola in una sola scrittura, l'altra scrittura riceve ora la forma usata a Taiwan: 岁 dà 歲 (non il raro 嵗), 里 dà 裡 e 账户 dà 帳戶.",
    ],
    de: [
      'Wenn du ein Wort nur in einer Schrift hinzufügst, bekommt die andere Schrift jetzt die in Taiwan übliche Form: 岁 ergibt 歲 (nicht das seltene 嵗), 里 ergibt 裡 und 账户 ergibt 帳戶.',
    ],
  },
  {
    id: '2026-11-17',
    items: [
      '"Basics of Chinese" has a new last screen with a few tips for learning, and the Pinyin screen links to a free Anki deck for practicing the sounds.',
    ],
    it: [
      'Le «Basi del cinese» hanno una nuova ultima schermata con qualche consiglio per imparare, e la schermata sul pinyin rimanda a un mazzo Anki gratuito per esercitare i suoni.',
    ],
    de: [
      'Die „Grundlagen des Chinesischen“ haben einen neuen letzten Bildschirm mit ein paar Tipps zum Lernen, und der Pinyin-Bildschirm verweist auf ein kostenloses Anki-Deck zum Üben der Laute.',
    ],
  },
  {
    id: '2026-11-16-3',
    items: [
      "A word's example sentence no longer comes up in Review right after the word itself: the two are kept a few minutes apart.",
    ],
    it: [
      "La frase d'esempio di una parola non compare più in Ripasso subito dopo la parola stessa: le due restano a qualche minuto di distanza.",
    ],
    de: [
      'Der Beispielsatz eines Wortes kommt in der Wiederholung nicht mehr direkt nach dem Wort selbst: Die beiden bleiben ein paar Minuten auseinander.',
    ],
  },
  {
    id: '2026-11-16-2',
    items: [
      'After "Learn 5 more", the boxes of today\'s words are back at the top and the card sits in its usual place.',
    ],
    it: [
      'Dopo "Imparane altre 5", le caselle delle parole di oggi tornano in alto e la carta sta al solito posto.',
    ],
    de: [
      'Nach "Noch 5 lernen" sind die Kästchen der heutigen Wörter wieder oben, und die Karte steht an ihrem gewohnten Platz.',
    ],
  },
  {
    id: '2026-11-16',
    items: [
      'In a browser tab, the Back button now closes an open pop-up instead of leaving the app.',
      '冉 (and 苒, 聃, 講, 構…) is accepted with its long 丨 written before the short 一 inside it.',
      '虐 and a few more characters are accepted in the stroke order of the mainland standard as well.',
    ],
    it: [
      'In una scheda del browser, il pulsante Indietro ora chiude una finestra aperta invece di uscire dall\'app.',
      '冉 (e 苒, 聃, 講, 構…) è accettato con il suo 丨 lungo scritto prima del 一 corto al suo interno.',
      '虐 e pochi altri caratteri sono accettati anche nell\'ordine dei tratti dello standard della Cina continentale.',
    ],
    de: [
      'In einem Browser-Tab schließt die Zurück-Taste jetzt ein geöffnetes Fenster, statt die App zu verlassen.',
      '冉 (und 苒, 聃, 講, 構…) wird akzeptiert, wenn sein langer Strich 丨 vor dem kurzen 一 darin geschrieben wird.',
      '虐 und ein paar weitere Zeichen werden auch in der Strichfolge des Standards der Volksrepublik China akzeptiert.',
    ],
  },
  {
    id: '2026-11-15-2',
    items: [
      'A meaning card now sits at the same height as the other kinds of card, even when it is the first one.',
      'Under Help in Settings, "About the app (website)" opens the new page about 玉兔中文 at yutuchinese.com.',
    ],
    it: [
      'La carta del significato ora sta alla stessa altezza delle altre carte, anche quando è la prima.',
      'In Impostazioni, sotto Aiuto, «Informazioni sull\'app (sito web)» apre la nuova pagina su 玉兔中文 su yutuchinese.com.',
    ],
    de: [
      'Eine Bedeutungskarte steht jetzt in gleicher Höhe wie die anderen Karten, auch wenn sie die erste ist.',
      'In den Einstellungen öffnet unter Hilfe „Über die App (Website)“ die neue Seite über 玉兔中文 auf yutuchinese.com.',
    ],
  },
  {
    id: '2026-11-15',
    items: [
      '必 (and 密, 秘, 泌…) is accepted with all its dots written before the long stroke.',
      '來 is accepted with its 丨 written right after the 一.',
    ],
    it: [
      '必 (e 密, 秘, 泌…) è accettato con tutti i suoi punti scritti prima del tratto lungo.',
      '來 è accettato con il suo 丨 scritto subito dopo il 一.',
    ],
    de: [
      '必 (und 密, 秘, 泌…) wird mit allen Punkten vor dem langen Strich angenommen.',
      '來 wird mit seinem 丨 direkt nach dem 一 angenommen.',
    ],
  },
  {
    id: '2026-11-12',
    items: [
      'The inside of 囪 in 聰 and 總 can be written like a 夕.',
      'The dot on top of 充, 流 and 育, written on its own, is now accepted when it goes steeply down.',
      'On a phone with room to spare, a sentence’s meaning on its writing card takes two lines instead of being cut after one.',
    ],
    it: [
      'L’interno di 囪 in 聰 e 總 si può scrivere come un 夕.',
      'Il punto in cima a 充, 流 e 育, scritto da solo, ora è accettato anche quando scende ripido.',
      'Su un telefono con spazio in più, il significato di una frase sulla sua carta di scrittura occupa due righe invece di essere tagliato dopo una.',
    ],
    de: [
      'Das Innere von 囪 in 聰 und 總 kann wie ein 夕 geschrieben werden.',
      'Der Punkt oben auf 充, 流 und 育, einzeln geschrieben, wird jetzt auch steil nach unten angenommen.',
      'Auf einem Handy mit genug Platz nimmt die Bedeutung eines Satzes auf seiner Schreibkarte zwei Zeilen ein, statt nach einer abgeschnitten zu werden.',
    ],
  },
  {
    id: '2026-11-11-3',
    items: [
      'The HSK lists now use Taiwan’s standard traditional forms (胸, 帳戶, 諮詢, 奇蹟, 身分, 想像…). Words you already added from them are put right by themselves, with your progress kept.',
      'HSK 3.0 no longer lists a few words twice in two spellings, such as 那裡 and 那裏. If you added a level before, you may still have both.',
    ],
    it: [
      'Le liste HSK ora usano le forme tradizionali standard di Taiwan (胸, 帳戶, 諮詢, 奇蹟, 身分, 想像…). Le parole che ne hai già aggiunto vengono corrette da sole, mantenendo i tuoi progressi.',
      'HSK 3.0 non elenca più due volte alcune parole in due grafie, come 那裡 e 那裏. Se avevi già aggiunto un livello, potresti averle ancora entrambe.',
    ],
    de: [
      'Die HSK-Listen verwenden jetzt die traditionellen Standardformen Taiwans (胸, 帳戶, 諮詢, 奇蹟, 身分, 想像…). Wörter, die du schon daraus hinzugefügt hast, werden von selbst berichtigt, dein Fortschritt bleibt erhalten.',
      'HSK 3.0 führt einige Wörter nicht mehr doppelt in zwei Schreibweisen, etwa 那裡 und 那裏. Wenn du schon eine Stufe hinzugefügt hast, hast du vielleicht noch beide.',
    ],
  },
  {
    id: '2026-11-11-2',
    items: [
      'Removing a word from its page while you are learning or reviewing it now goes on to the next card, and Learn’s list of today’s words no longer shows it.',
    ],
    it: [
      'Se rimuovi una parola dalla sua pagina mentre la stai imparando o ripassando, ora si passa alla carta successiva, e l’elenco delle parole di oggi in Impara non la mostra più.',
    ],
    de: [
      'Wenn du ein Wort auf seiner Seite entfernst, während du es lernst oder wiederholst, geht es jetzt mit der nächsten Karte weiter, und die Liste der heutigen Wörter in Lernen zeigt es nicht mehr.',
    ],
  },
  {
    id: '2026-11-11',
    items: [
      'A new icon: 兔 written by the calligrapher 南蠻大熊, on a moon of handmade paper in an ink-wash night sky. The browser tab shows the moon alone.',
    ],
    it: [
      'Una nuova icona: 兔 scritto dal calligrafo 南蠻大熊, su una luna di carta fatta a mano in un cielo notturno d’inchiostro. La scheda del browser mostra solo la luna.',
    ],
    de: [
      'Ein neues Symbol: 兔, geschrieben vom Kalligraphen 南蠻大熊, auf einem Mond aus handgeschöpftem Papier in einem Nachthimmel aus Tusche. Der Browser-Tab zeigt nur den Mond.',
    ],
  },
  {
    id: '2026-11-10-4',
    items: [
      '垂 (in 睡, 郵, 錘) can be written with its long 丨 after the levels: the middle level stroke, the two short strokes, the next level stroke, then the 丨.',
      'The first stroke of 匕 (in 北, 比, 化) can be written from right to left.',
    ],
    it: [
      '垂 (in 睡, 郵, 錘) si può scrivere con il lungo 丨 dopo i tratti orizzontali: il tratto orizzontale di mezzo, i due tratti brevi, il tratto orizzontale successivo, poi il 丨.',
      'Il primo tratto di 匕 (in 北, 比, 化) si può scrivere da destra a sinistra.',
    ],
    de: [
      '垂 (in 睡, 郵, 錘) lässt sich mit dem langen 丨 nach den Querstrichen schreiben: der mittlere Querstrich, die zwei kurzen Striche, der nächste Querstrich, dann das 丨.',
      'Der erste Strich von 匕 (in 北, 比, 化) lässt sich von rechts nach links schreiben.',
    ],
  },
  {
    id: '2026-11-10-3',
    items: [
      'Review no longer flashes a card that can’t be written before your first card. A word whose characters have no stroke data is now pointed out when you add it or change its characters.',
      'Saving a changed word is quick again, and says “Saving…” while it does.',
      'Without an internet connection, a word’s sound no longer comes late, and several words no longer play all at once.',
    ],
    it: [
      'Ripasso non mostra più per un attimo una carta che non si può scrivere prima della tua prima carta. Una parola i cui caratteri non hanno dati sui tratti ora viene segnalata quando la aggiungi o ne cambi i caratteri.',
      'Salvare una parola modificata è di nuovo veloce, e mentre lo fa dice «Salvataggio…».',
      'Senza connessione a internet, il suono di una parola non arriva più in ritardo, e più parole non si sentono più tutte insieme.',
    ],
    de: [
      'Beim Wiederholen blitzt vor deiner ersten Karte keine Karte mehr auf, die sich nicht schreiben lässt. Ein Wort, für dessen Zeichen es keine Strichdaten gibt, wird jetzt angezeigt, wenn du es hinzufügst oder seine Zeichen änderst.',
      'Ein geändertes Wort zu speichern geht wieder schnell und zeigt dabei „Wird gespeichert…“.',
      'Ohne Internetverbindung kommt der Klang eines Wortes nicht mehr verspätet, und mehrere Wörter erklingen nicht mehr alle auf einmal.',
    ],
  },
  {
    id: '2026-11-10-2',
    items: [
      'The app has its own address now: yutuchinese.com. Your words, progress and settings come along, and the old address only hands them over.',
      'Installed the app? Install it again from yutuchinese.com and remove the old one.',
    ],
    it: [
      'L’app ha ora un indirizzo tutto suo: yutuchinese.com. Le tue parole, i progressi e le impostazioni vengono con te, e il vecchio indirizzo si limita a trasferirli.',
      'Hai installato l’app? Installala di nuovo da yutuchinese.com e rimuovi quella vecchia.',
    ],
    de: [
      'Die App hat jetzt eine eigene Adresse: yutuchinese.com. Deine Wörter, dein Fortschritt und deine Einstellungen kommen mit, und die alte Adresse übergibt sie nur noch.',
      'Du hast die App installiert? Installiere sie erneut von yutuchinese.com und entferne die alte.',
    ],
  },
  {
    id: '2026-11-10',
    items: [
      'Review several decks at once: Review’s deck chooser now has tickboxes. Tick as many decks as you like, and your cards in simplified (or traditional) with them; All words, at the top, unticks the rest.',
      'Every entry in Review’s deck chooser now says how many cards are due in it.',
    ],
    it: [
      'Ripassa più mazzi insieme: la scelta del mazzo in Ripasso ora ha delle caselle. Spunta tutti i mazzi che vuoi, e con loro le tue carte in semplificato (o tradizionale); Tutte le parole, in cima, toglie le altre spunte.',
      'Ogni voce nella scelta del mazzo in Ripasso ora dice quante carte ha da ripassare.',
    ],
    de: [
      'Mehrere Stapel auf einmal wiederholen: Die Stapelauswahl beim Wiederholen hat jetzt Kästchen. Hake so viele Stapel an, wie du möchtest, und deine Karten in Kurzzeichen (oder Langzeichen) dazu; Alle Wörter, ganz oben, entfernt die übrigen Haken.',
      'Jeder Eintrag der Stapelauswahl beim Wiederholen zeigt jetzt, wie viele Karten darin fällig sind.',
    ],
  },
  {
    id: '2026-11-09-8',
    items: ['Syncing: if another of your devices has a newer version of the app, this one now says to update it, and waits, rather than saying changes couldn’t be opened.'],
    it: ['Sincronizzazione: se un altro dei tuoi dispositivi ha una versione più recente dell’app, questo ora dice di aggiornarla, e aspetta, invece di dire che le modifiche non si sono potute aprire.'],
    de: ['Synchronisierung: Hat ein anderes deiner Geräte eine neuere Version der App, sagt dieses jetzt, dass du es aktualisieren sollst, und wartet, statt zu melden, dass sich Änderungen nicht öffnen ließen.'],
  },
  {
    id: '2026-11-09-7',
    items: ['On a phone, the Show list in Words is now as wide as the screen, so its choices are no longer cut short.'],
    it: ['Sul telefono, l’elenco Mostra in Parole ora è largo quanto lo schermo, così le sue scelte non vengono più tagliate.'],
    de: ['Auf dem Handy ist die Liste Zeigen unter Wörter jetzt so breit wie der Bildschirm, sodass ihre Einträge nicht mehr abgeschnitten werden.'],
  },
  {
    id: '2026-11-09-6',
    items: [
      'A word’s page now has its simplified (or traditional) form, folded above Cards: what changes in it and where else that change appears. It is on every word written differently, learned or not, if you use both scripts or Also read simplified.',
      'In Words, Show › Studied simplified forms lists the words whose other form you have learned, each with both forms.',
    ],
    it: [
      'La pagina di una parola ora ha la sua forma semplificata (o tradizionale), chiusa sopra Carte: cosa cambia e dove altro compare quel cambiamento. C’è per ogni parola scritta in modo diverso, studiata o no, se usi entrambe le scritture o Leggere anche i semplificati.',
      'In Parole, Mostra › Forme semplificate studiate elenca le parole di cui hai imparato l’altra forma, ognuna con entrambe le forme.',
    ],
    de: [
      'Die Seite eines Wortes zeigt jetzt seine Kurzzeichen- (oder Langzeichen-)Form, zugeklappt über Karten: was sich ändert und wo diese Änderung sonst vorkommt. Sie steht bei jedem Wort, das unterschiedlich geschrieben wird, gelernt oder nicht, wenn du beide Schriften nutzt oder Auch Kurzzeichen lesen.',
      'Unter Wörter listet Zeigen › Gelernte Kurzzeichen die Wörter, deren andere Form du gelernt hast, jedes mit beiden Formen.',
    ],
  },
  {
    id: '2026-11-09-5',
    items: [
      'With Also read simplified (or traditional) on, Review’s deck chooser has your cards in the other script first: choose them to review only those.',
      '么 (yāo, “tiny”) is no longer taught as changing to 幺: they are two ways of writing one character, and in simplified text 么 nearly always stands for 麼 (as in 什麼).',
    ],
    it: [
      'Con Leggere anche i semplificati (o i tradizionali) attivo, la scelta del mazzo in Ripasso ha per prime le tue carte nell’altra scrittura: sceglile per ripassare solo quelle.',
      '么 (yāo, “minuscolo”) non viene più insegnato come se diventasse 幺: sono due modi di scrivere lo stesso carattere, e nei testi semplificati 么 sta quasi sempre per 麼 (come in 什麼).',
    ],
    de: [
      'Mit Auch Kurzzeichen (oder Langzeichen) lesen stehen in der Stapelauswahl beim Wiederholen deine Karten in der anderen Schrift an erster Stelle: Wähle sie, um nur diese zu wiederholen.',
      '么 (yāo, „winzig“) wird nicht mehr so gelehrt, als würde es zu 幺: Es sind zwei Schreibweisen desselben Zeichens, und in Kurzzeichentexten steht 么 fast immer für 麼 (wie in 什麼).',
    ],
  },
  {
    id: '2026-11-09-4',
    items: ['方 may be written with its ノ before its ㇆, as many native writers do, wherever it appears (放, 房, 旁, 訪…).'],
    it: ['方 si può scrivere con la ノ prima del ㇆, come fanno molti madrelingua, ovunque compaia (放, 房, 旁, 訪…).'],
    de: ['方 darf mit dem ノ vor dem ㇆ geschrieben werden, wie es viele Muttersprachler tun, überall, wo es vorkommt (放, 房, 旁, 訪…).'],
  },
  {
    id: '2026-11-09-3',
    items: [
      'Learn to read the other script, if you like: switch on Also read simplified (or traditional) in Settings › Chinese. Learn then teaches each change once, on one of your words, shows where else it appears, and adds cards for reading the word in that script. Changes of a stroke or so are left out.',
    ],
    it: [
      'Impara a leggere l’altra scrittura, se vuoi: attiva Leggere anche i semplificati (o i tradizionali) in Impostazioni › Cinese. Impara insegna allora ogni cambiamento una volta, su una delle tue parole, mostra dove altro compare e aggiunge carte per leggere la parola in quella scrittura. I cambiamenti di un tratto o poco più sono lasciati fuori.',
    ],
    de: [
      'Lerne die andere Schrift lesen, wenn du möchtest: Schalte Auch Kurzzeichen (oder Langzeichen) lesen ein unter Einstellungen › Chinesisch. Lernen bringt dir dann jede Änderung einmal bei, an einem deiner Wörter, zeigt, wo sie noch vorkommt, und fügt Karten hinzu, um das Wort in dieser Schrift zu lesen. Änderungen von etwa einem Strich bleiben außen vor.',
    ],
  },
  {
    id: '2026-11-09-2',
    items: ['Your sync code, once shown again in Settings, is hidden when you close Settings.'],
    it: ['Il codice di sincronizzazione, se lo mostri di nuovo nelle Impostazioni, viene nascosto quando chiudi le Impostazioni.'],
    de: ['Dein Synchronisierungscode wird, wenn du ihn in den Einstellungen erneut anzeigst, beim Schließen der Einstellungen wieder verborgen.'],
  },
  {
    id: '2026-11-09',
    items: [
      'Sync between devices: your words, progress and settings stay the same on your phone, tablet and computer. Everything is encrypted on your device before it is sent, and there is no account to make. Turn it on in Settings › Your data and backups.',
      'Importing a backup no longer freezes the app: you can keep using it while the file is read.',
      'Adding a list of words is simpler: choose a file or paste it, see at once what was found, and add it with one button.',
      'Choosing a deck in Review asks again how many cards you want, and two cards close together no longer mix up the word being written.',
    ],
    it: [
      'Sincronizzazione tra dispositivi: le tue parole, i progressi e le impostazioni restano uguali su telefono, tablet e computer. Tutto viene cifrato sul tuo dispositivo prima di essere inviato, e non c’è nessun account da creare. Attivala in Impostazioni › I tuoi dati e i backup.',
      'Importare un backup non blocca più l’app: puoi continuare a usarla mentre il file viene letto.',
      'Aggiungere una lista di parole è più semplice: scegli un file o incollalo, vedi subito cosa è stato trovato e aggiungilo con un solo pulsante.',
      'Scegliendo un mazzo nel Ripasso ti viene chiesto di nuovo quante carte vuoi, e due carte vicine non confondono più la parola che stai scrivendo.',
    ],
    de: [
      'Synchronisierung zwischen Geräten: Deine Wörter, dein Fortschritt und deine Einstellungen bleiben auf Handy, Tablet und Computer gleich. Alles wird auf deinem Gerät verschlüsselt, bevor es gesendet wird, und du musst kein Konto anlegen. Schalte sie ein unter Einstellungen › Deine Daten und Sicherungen.',
      'Das Importieren einer Sicherung friert die App nicht mehr ein: Du kannst sie weiter benutzen, während die Datei gelesen wird.',
      'Eine Wortliste hinzuzufügen ist einfacher: Wähle eine Datei oder füge sie ein, sieh sofort, was gefunden wurde, und füge sie mit einem Knopf hinzu.',
      'Beim Wählen eines Stapels im Wiederholen wirst du wieder gefragt, wie viele Karten du möchtest, und zwei kurz aufeinanderfolgende Karten bringen das geschriebene Wort nicht mehr durcheinander.',
    ],
  },
  {
    id: '2026-11-07',
    items: [
      'Importing from Skritter now explains how to get your data: a letter to send Skritter’s support, ready to copy, that fits where you live.',
    ],
    it: [
      'L’importazione da Skritter ora spiega come avere i tuoi dati: una lettera da mandare al supporto di Skritter, pronta da copiare, adatta a dove vivi.',
    ],
    de: [
      'Der Import aus Skritter erklärt jetzt, wie du an deine Daten kommst: ein Brief an den Support von Skritter, fertig zum Kopieren, passend dazu, wo du wohnst.',
    ],
  },
  {
    id: '2026-11-06',
    items: [
      'A word’s page, About in Review and Add sentence open faster, most of all with a long study history.',
      'In Learn, tap a word in the row of today’s words to open its page; About sits beside I know this word at every step.',
      'When writing traditional, more characters with 忄, such as 愉, accept it in the Taiwan order (丶 丨 丶).',
      'Look-alike strokes side by side, such as 巛 in 經 and 癶 in 發, are no longer refused when written a little off their place.',
      '600 more learning tips for HSK level 5 were checked and rewritten.',
    ],
    it: [
      'La pagina di una parola, Info nel Ripasso e Aggiungi frase si aprono più in fretta, soprattutto con una lunga storia di studio.',
      'In Impara, tocca una parola nella riga delle parole di oggi per aprire la sua pagina; Info è accanto a La conosco già in ogni passo.',
      'Scrivendo in tradizionale, altri caratteri con 忄, come 愉, lo accettano nell’ordine di Taiwan (丶 丨 丶).',
      'Tratti uguali uno accanto all’altro, come 巛 in 經 e 癶 in 發, non vengono più rifiutati se scritti un po’ fuori posto.',
      'Altri 600 consigli di studio del livello HSK 5 sono stati verificati e riscritti.',
    ],
    de: [
      'Die Seite eines Worts, Info beim Wiederholen und Satz hinzufügen öffnen sich schneller, vor allem bei langer Lerngeschichte.',
      'Unter Lernen öffnet ein Tippen auf ein Wort in der Reihe der heutigen Wörter seine Seite; Info steht bei jedem Schritt neben Kenne ich schon.',
      'Beim Schreiben in traditionellen Zeichen akzeptieren weitere Zeichen mit 忄, etwa 愉, es in der Reihenfolge Taiwans (丶 丨 丶).',
      'Gleich aussehende Striche nebeneinander, etwa 巛 in 經 und 癶 in 發, werden nicht mehr abgelehnt, wenn sie etwas neben ihrem Platz stehen.',
      'Weitere 600 Lerntipps für HSK-Stufe 5 wurden geprüft und neu geschrieben.',
    ],
  },
  {
    id: '2026-11-05-2',
    items: [
      '遍, 腿 and 還 also accept the mainland shapes of their strokes, such as the dot on top of 戶 in 遍.',
      'A character written with a few refused strokes, within what it allows, now suggests Good rather than Hard.',
    ],
    it: [
      '遍, 腿 e 還 accettano anche le forme dei tratti della Cina continentale, come il punto sopra 戶 in 遍.',
      'Un carattere scritto con qualche tratto rifiutato, entro il margine consentito, ora suggerisce Bene invece di Difficile.',
    ],
    de: [
      '遍, 腿 und 還 akzeptieren auch die Strichformen des Festlands, etwa den Punkt über 戶 in 遍.',
      'Ein Zeichen mit wenigen abgelehnten Strichen, im erlaubten Rahmen, schlägt jetzt Gut statt Schwer vor.',
    ],
  },
  {
    id: '2026-11-05',
    items: [
      'The names of Chinese dynasties and periods, from 夏 to 清, have learning tips; what they say about history was checked against Wikipedia.',
      'Many more words have learning tips, and older tips for HSK levels 4 and 5 were rewritten.',
    ],
    it: [
      'I nomi delle dinastie e dei periodi cinesi, da 夏 a 清, hanno consigli di studio; ciò che dicono sulla storia è stato verificato su Wikipedia.',
      'Molte altre parole hanno consigli di studio, e i consigli più vecchi dei livelli HSK 4 e 5 sono stati riscritti.',
    ],
    de: [
      'Die Namen chinesischer Dynastien und Epochen, von 夏 bis 清, haben Lerntipps; was sie über Geschichte sagen, wurde mit Wikipedia abgeglichen.',
      'Viele weitere Wörter haben Lerntipps, und ältere Tipps für die HSK-Stufen 4 und 5 wurden neu geschrieben.',
    ],
  },
  {
    id: '2026-11-04',
    items: [
      'Strokes are graded a little less strictly.',
      'The 艹 of 薦, 夢, 舊, 蓋 and other less common characters may be written in three strokes, or in four in the Taiwan order.',
      'The dot under 人 in 食, 飽, 飯 and others may be written steeply down.',
      'A new setting in Settings › Daily study adds a word\'s example sentence when you learn the word. It is off unless you turn it on.',
    ],
    it: [
      'I tratti sono valutati in modo un po\' meno severo.',
      'Il 艹 di 薦, 夢, 舊, 蓋 e di altri caratteri meno comuni si può scrivere in tre tratti, oppure in quattro nell\'ordine di Taiwan.',
      'Il punto sotto 人 in 食, 飽, 飯 e altri si può scrivere ripido verso il basso.',
      'Una nuova impostazione in Impostazioni › Studio quotidiano aggiunge la frase d\'esempio di una parola quando impari la parola. È disattivata finché non la attivi.',
    ],
    de: [
      'Striche werden etwas weniger streng bewertet.',
      'Das 艹 von 薦, 夢, 舊, 蓋 und anderen selteneren Zeichen darf in drei Strichen geschrieben werden oder in vier in der taiwanischen Reihenfolge.',
      'Der Punkt unter 人 in 食, 飽, 飯 und anderen darf steil nach unten geschrieben werden.',
      'Eine neue Einstellung unter Einstellungen › Tägliches Lernen fügt den Beispielsatz eines Worts hinzu, wenn du das Wort lernst. Sie ist aus, bis du sie einschaltest.',
    ],
  },
  {
    id: '2026-11-02-2',
    items: [
      'The middle of 垂 in 郵, 睡 and the lower part of 華 may be written like 艹 in three strokes: one stroke across, then the two short uprights.',
    ],
    it: [
      'La parte centrale di 垂 in 郵, 睡 e nella parte bassa di 華 si può scrivere come 艹 in tre tratti: un tratto orizzontale, poi i due brevi tratti verticali.',
    ],
    de: [
      'Die Mitte von 垂 in 郵, 睡 und im unteren Teil von 華 darf wie 艹 in drei Strichen geschrieben werden: ein Querstrich, dann die zwei kurzen senkrechten Striche.',
    ],
  },
  {
    id: '2026-11-02',
    items: [
      'In 骨 and the characters with it (體, 髒, 滑…), the two short strokes inside the box at the top may be written in either order, the level stroke first or the upright first.',
      'In 骨 itself and others drawn with one turning stroke in the box, it may also be written as two strokes.',
    ],
    it: [
      'In 骨 e nei caratteri che lo contengono (體, 髒, 滑…), i due brevi tratti dentro il riquadro in alto si possono scrivere in entrambi gli ordini, prima quello orizzontale o prima quello verticale.',
      'In 骨 stesso e negli altri disegnati con un solo tratto piegato nel riquadro, si può anche scrivere in due tratti.',
    ],
    de: [
      'In 骨 und den Zeichen, die es enthalten (體, 髒, 滑…), dürfen die zwei kurzen Striche im Kästchen oben in beiden Reihenfolgen geschrieben werden, zuerst der waagrechte oder zuerst der senkrechte.',
      'In 骨 selbst und anderen, die im Kästchen mit einem einzigen abknickenden Strich gezeichnet sind, darf es auch in zwei Strichen geschrieben werden.',
    ],
  },
  {
    id: '2026-11-01-2',
    items: [
      'The right part of 極 may be written with its short slanting stroke and the turn after it in one go.',
      'On the page of a character that is not yet yours, "Add to my words" fits inside the pop-up even with a long deck name.',
    ],
    it: [
      'La parte destra di 極 si può scrivere con il breve tratto obliquo e la piega che lo segue in un solo tratto.',
      'Nella pagina di un carattere che non è ancora tuo, "Aggiungi alle mie parole" sta dentro la finestra anche con un nome di mazzo lungo.',
    ],
    de: [
      'Der rechte Teil von 極 darf mit dem kurzen schrägen Strich und der Wendung danach in einem Zug geschrieben werden.',
      'Auf der Seite eines Zeichens, das noch nicht deins ist, passt „Zu meinen Wörtern“ ins Fenster, auch bei einem langen Stapelnamen.',
    ],
  },
  {
    id: '2026-11-01',
    items: [
      'Every deck is chosen from the same folding list now: in Words, Select words, Deck settings and on a word\'s page.',
      'The start of Review, asking how many cards, is in the middle of the screen, and so is the screen with nothing left.',
    ],
    it: [
      'Ogni mazzo si sceglie ora dallo stesso elenco pieghevole: in Parole, Seleziona parole, Impostazioni del mazzo e nella pagina di una parola.',
      'L’inizio del Ripasso, che chiede quante carte, è al centro dello schermo, e così la schermata quando non resta niente.',
    ],
    de: [
      'Jeder Stapel wird jetzt aus derselben aufklappbaren Liste gewählt: in Wörter, Wörter auswählen, den Stapel-Einstellungen und auf der Seite eines Worts.',
      'Der Anfang von Wiederholen, der fragt, wie viele Karten, steht in der Mitte des Bildschirms, ebenso der Bildschirm, wenn nichts mehr übrig ist.',
    ],
  },
  {
    id: '2026-10-31-4',
    items: ['The introduction offers to bring your words over from Skritter too, beside Anki.'],
    it: ['L’introduzione propone di portare le tue parole anche da Skritter, oltre che da Anki.'],
    de: ['Die Einführung bietet an, deine Wörter auch aus Skritter mitzubringen, neben Anki.'],
  },
  {
    id: '2026-10-31-3',
    items: [
      'Decks are listed in your own order. Tap Edit beside the heading to move, rename or delete them.',
      'The pinyin shows 一 and 不 in the tone they are spoken in: búshì, yígè.',
      'Going back from a card you have begun writing, and coming back to it, finds it as you left it.',
      'A card you look back at in Review has "About this word", with Suspend and Start over.',
      'More handwriting is accepted: 艹 in three strokes in 觀, 警 and 護; 充, 流 and 育 with the dot on its own; the top of 王 in 聽 written low.',
      'The Progress tab says "Loading…" while it counts.',
    ],
    it: [
      'I mazzi sono elencati nel tuo ordine. Tocca Modifica accanto al titolo per spostarli, rinominarli o eliminarli.',
      'Il pinyin mostra 一 e 不 nel tono in cui si pronunciano: búshì, yígè.',
      'Tornando indietro da una carta che hai iniziato a scrivere, e poi tornandoci, la ritrovi come l’hai lasciata.',
      'Una carta che riguardi in Ripasso ha "Info su questa parola", con Sospendi e Ricomincia.',
      'Si accetta più scrittura a mano: 艹 in tre tratti in 觀, 警 e 護; 充, 流 e 育 con il punto a sé; la parte alta di 王 in 聽 scritta in basso.',
      'La scheda Progressi dice "Caricamento…" mentre conta.',
    ],
    de: [
      'Stapel stehen in deiner eigenen Reihenfolge. Tippe neben der Überschrift auf Bearbeiten, um sie zu verschieben, umzubenennen oder zu löschen.',
      'Das Pinyin zeigt 一 und 不 im Ton, in dem sie gesprochen werden: búshì, yígè.',
      'Gehst du von einer begonnenen Karte zurück und kommst wieder, findest du sie, wie du sie verlassen hast.',
      'Eine Karte, auf die du in Wiederholen zurückblickst, hat „Über dieses Wort“, mit Aussetzen und Neu beginnen.',
      'Mehr Handschrift wird angenommen: 艹 in drei Strichen in 觀, 警 und 護; 充, 流 und 育 mit dem Punkt für sich; der obere Teil von 王 in 聽 tief geschrieben.',
      'Der Tab Fortschritt zeigt „Wird geladen…“, während er zählt.',
    ],
  },
  {
    id: '2026-10-31-2',
    items: [
      'Choosing the deck to study is shorter: the decks inside another are folded away, and each shows only its own name.',
      'The deck can be changed while a card is up: tap its name at the top of the card (in Learn on a phone, the picture of cards beside ☰).',
    ],
    it: [
      'Scegliere il mazzo da studiare è più semplice: i mazzi dentro un altro sono chiusi, e ognuno mostra solo il proprio nome.',
      'Il mazzo si può cambiare mentre una carta è aperta: tocca il suo nome in cima alla carta (in Impara sul telefono, l’immagine delle carte accanto a ☰).',
    ],
    de: [
      'Den Stapel zum Lernen zu wählen ist kürzer: Stapel in einem anderen sind eingeklappt, und jeder zeigt nur seinen eigenen Namen.',
      'Der Stapel lässt sich wechseln, während eine Karte offen ist: Tippe auf seinen Namen oben an der Karte (in Lernen auf dem Handy auf das Bild mit den Karten neben ☰).',
    ],
  },
  {
    id: '2026-10-31',
    items: [
      'Learn goes straight from one word to the next, with no stop in between. Today’s words are shown at the top, and the word you are writing from memory is hidden there.',
      'At the end of today’s words, Learn lists them, with "Review them now" and "Learn 5 more".',
      'Rewritten, fuller learning tips for 300 more words of HSK level 2, checked by a second AI model.',
    ],
    it: [
      'Impara passa subito da una parola alla successiva, senza fermarsi in mezzo. Le parole di oggi sono mostrate in alto, e la parola che stai scrivendo a memoria lì è nascosta.',
      'Alla fine delle parole di oggi, Impara le elenca, con "Ripassale ora" e "Imparane altre 5".',
      'Consigli di studio riscritti e più completi per altre 300 parole del livello 2 dell’HSK, verificati da un secondo modello di IA.',
    ],
    de: [
      'Lernen geht ohne Halt direkt von einem Wort zum nächsten. Die Wörter von heute stehen oben, und das Wort, das du aus dem Gedächtnis schreibst, ist dort verborgen.',
      'Am Ende der Wörter von heute listet Lernen sie auf, mit „Jetzt wiederholen“ und „Noch 5 lernen“.',
      'Neu geschriebene, ausführlichere Lerntipps für 300 weitere Wörter der HSK-Stufe 2, von einem zweiten KI-Modell geprüft.',
    ],
  },
  {
    id: '2026-10-30-3',
    items: [
      'In traditional characters, strokes written in their mainland shape are accepted too: the dot under 人 in 食 and 飯, the dot on top of 戶 in 房, the last stroke of the 𠂉 in 藍, the dots of 雨. The app still shows the Taiwan form.',
      '艹 may be written in three strokes, as most fonts show it: one stroke across, then the two short uprights.',
    ],
    it: [
      'Nei caratteri tradizionali sono accettati anche i tratti scritti nella forma della Cina continentale: il punto sotto 人 in 食 e 飯, il punto sopra 戶 in 房, l’ultimo tratto di 𠂉 in 藍, i punti di 雨. L’app mostra sempre la forma di Taiwan.',
      '艹 si può scrivere in tre tratti, come lo mostrano quasi tutti i caratteri tipografici: un tratto orizzontale, poi i due brevi tratti verticali.',
    ],
    de: [
      'Bei traditionellen Zeichen werden auch Striche in ihrer Form vom Festland angenommen: der Punkt unter 人 in 食 und 飯, der Punkt oben auf 戶 in 房, der letzte Strich von 𠂉 in 藍, die Punkte von 雨. Die App zeigt weiterhin die Form aus Taiwan.',
      '艹 darf in drei Strichen geschrieben werden, wie die meisten Schriften es zeigen: ein Querstrich, dann die zwei kurzen senkrechten Striche.',
    ],
  },
  {
    id: '2026-10-30-2',
    items: [
      'A word list with traditional characters in the first column and simplified in the second is now read the right way round; checking the list says so.',
    ],
    it: [
      'Un elenco di parole con i caratteri tradizionali nella prima colonna e quelli semplificati nella seconda ora viene letto nel verso giusto; il controllo dell’elenco lo segnala.',
    ],
    de: [
      'Eine Wortliste mit traditionellen Zeichen in der ersten Spalte und vereinfachten in der zweiten wird jetzt richtig herum gelesen; die Prüfung der Liste sagt das an.',
    ],
  },
  {
    id: '2026-10-30',
    items: [
      'Rewritten, fuller learning tips for 100 words of HSK level 2, checked by a second AI model.',
    ],
    it: [
      'Consigli di studio riscritti e più completi per 100 parole del livello 2 dell’HSK, verificati da un secondo modello di IA.',
    ],
    de: [
      'Neu geschriebene, ausführlichere Lerntipps für 100 Wörter der HSK-Stufe 2, von einem zweiten KI-Modell geprüft.',
    ],
  },
  {
    id: '2026-10-29-3',
    items: [
      'Learning tips for 300 more words on the way to B2.',
      'The box beside "Learning tips" now has three kinds: ✓ when a native speaker has read the tip, AI in a solid box when a second AI model has checked it, AI in a dashed box when nothing has. Tap it to see what was done.',
    ],
    it: [
      'Consigli di studio per altre 300 parole verso il livello B2.',
      'Il riquadro accanto a «Consigli di studio» ora è di tre tipi: ✓ se l’ha letto un madrelingua, IA in un riquadro pieno se l’ha verificato un secondo modello di IA, IA in un riquadro tratteggiato se nessuno l’ha verificato. Toccalo per vedere cosa è stato fatto.',
    ],
    de: [
      'Lerntipps für 300 weitere Wörter auf dem Weg zu B2.',
      'Das Kästchen neben „Lerntipps“ gibt es jetzt in drei Arten: ✓, wenn eine Person mit Chinesisch als Muttersprache den Tipp gelesen hat, KI mit durchgezogenem Rahmen, wenn ein zweites KI-Modell ihn geprüft hat, KI mit gestricheltem Rahmen, wenn niemand ihn geprüft hat. Tippe darauf, um zu sehen, was gemacht wurde.',
    ],
  },
  {
    id: '2026-10-29-2',
    items: [
      'On a tall screen, such as a tablet held upright, the card sits a little higher, with more of the spare room below it than above.',
    ],
    it: [
      'Su uno schermo alto, come un tablet in verticale, la carta sta un po’ più in alto, con più spazio libero sotto che sopra.',
    ],
    de: [
      'Auf einem hohen Bildschirm, etwa einem hochkant gehaltenen Tablet, sitzt die Karte etwas höher, mit mehr freiem Platz darunter als darüber.',
    ],
  },
  {
    id: '2026-10-29',
    items: [
      'New in Settings › Daily study: "How much to remember", from 80% to 95%. Higher means many more reviews; a change applies from each card\'s next review.',
      'Learning tips are now in the script you study, simplified or traditional (Taiwan\'s forms), and "How to remember it" has tips for simplified forms too.',
      'Learning tips for more words and "How to remember it" for many more characters.',
    ],
    it: [
      'Novità in Impostazioni › Studio quotidiano: «Quanto ricordare», dall’80% al 95%. Più alto significa molti più ripassi; una modifica vale dal prossimo ripasso di ogni carta.',
      'I consigli di studio ora sono nella scrittura che studi, semplificata o tradizionale (le forme di Taiwan), e «Come ricordarlo» ha consigli anche per le forme semplificate.',
      'Consigli di studio per altre parole e «Come ricordarlo» per molti altri caratteri.',
    ],
    de: [
      'Neu unter Einstellungen › Tägliches Lernen: „Wie viel behalten“, von 80 % bis 95 %. Höher heißt viel mehr Wiederholungen; eine Änderung gilt ab der nächsten Wiederholung jeder Karte.',
      'Lerntipps stehen jetzt in der Schrift, die du lernst, vereinfacht oder traditionell (die Formen Taiwans), und „So merkst du es dir“ hat auch Tipps für vereinfachte Formen.',
      'Lerntipps für weitere Wörter und „So merkst du es dir“ für viele weitere Zeichen.',
    ],
  },
  {
    id: '2026-10-28',
    items: [
      'Learning tips for more words, and "How to remember it" for more characters. On the newest tips, a tap on the AI box beside "Learning tips" says how they were checked.',
    ],
    it: [
      'Consigli di studio per altre parole e «Come ricordarlo» per altri caratteri. Sui consigli più recenti, un tocco sul riquadro IA accanto a «Consigli di studio» dice come sono stati verificati.',
    ],
    de: [
      'Lerntipps für weitere Wörter und „So merkst du es dir“ für weitere Zeichen. Bei den neuesten Tipps sagt ein Tippen auf das KI-Kästchen neben „Lerntipps“, wie sie geprüft wurden.',
    ],
  },
  {
    id: '2026-10-27-2',
    items: [
      'A bigger writing area on smaller phones: the buttons under it take one row, "Practice again" sits on its bottom edge, and while you practice, "Done practicing" brings the grades back.',
      'Tone cards wait for a tap after a right tone too, so a tap to go on is never taken for the neutral tone. A tone button or a drawn mark answers the next character straight away.',
      'On a word\'s page, each character with a sound part now says how far that part still gives the sound: the same, only the tone differs, rhymes, a hint, or changed since.',
      'Some characters have a new "How to remember it": a short memory aid written by AI, under the lines on how the character is built. Learning tips for more words, too.',
    ],
    it: [
      'Un’area di scrittura più grande sui telefoni più piccoli: i pulsanti sotto stanno su una riga, «Esercitati ancora» è sul suo bordo inferiore e, mentre ti eserciti, «Fine esercizio» riporta i voti.',
      'Le carte dei toni aspettano un tocco anche dopo un tono giusto, così un tocco per andare avanti non viene mai preso per il tono neutro. Un pulsante del tono o un segno disegnato risponde subito al carattere successivo.',
      'Nella pagina di una parola, ogni carattere con una parte fonetica ora dice quanto quella parte indica ancora il suono: uguale, cambia solo il tono, fa rima, un indizio, o cambiato da allora.',
      'Alcuni caratteri hanno un nuovo «Come ricordarlo»: un breve aiuto per la memoria scritto dall’IA, sotto le righe su come è fatto il carattere. E consigli di studio per altre parole.',
    ],
    de: [
      'Eine größere Schreibfläche auf kleineren Handys: Die Knöpfe darunter passen in eine Reihe, „Noch mal üben“ sitzt an ihrem unteren Rand, und beim Üben bringt „Üben beenden“ die Bewertungen zurück.',
      'Tonkarten warten auch nach einem richtigen Ton auf ein Tippen, damit ein Tippen zum Weitergehen nie als neutraler Ton zählt. Ein Tonknopf oder ein gezeichnetes Zeichen beantwortet gleich das nächste Zeichen.',
      'Auf der Seite eines Wortes sagt jedes Zeichen mit einem Lautteil jetzt, wie gut dieser Teil noch den Klang angibt: gleich, nur der Ton ist anders, reimt sich, ein Hinweis, oder seitdem verändert.',
      'Manche Zeichen haben ein neues „So merkst du es dir“: eine kurze, von KI geschriebene Merkhilfe unter den Zeilen zum Aufbau des Zeichens. Und Lerntipps für weitere Wörter.',
    ],
  },
  {
    id: '2026-10-27',
    items: [
      'Done for the day and want more? "Practice again" at the end of Review goes through today\'s cards once more, the ones you missed first, and then all your cards if you like. Practice is never saved, so your schedule stays as it was.',
    ],
    it: [
      'Finito per oggi e ne vuoi ancora? «Esercitati ancora» alla fine del Ripasso ripropone le carte di oggi, prima quelle sbagliate, e poi tutte le tue carte, se vuoi. L’esercizio non viene mai salvato, quindi il tuo programma resta com’era.',
    ],
    de: [
      'Für heute fertig und willst mehr? „Noch mal üben“ am Ende der Wiederholung geht die Karten von heute noch einmal durch, die verpassten zuerst, und danach, wenn du magst, alle deine Karten. Üben wird nie gespeichert, dein Zeitplan bleibt also, wie er war.',
    ],
  },
  {
    id: '2026-10-26',
    items: [
      'Readings can be shown in zhuyin, or in zhuyin and pinyin together: "Readings in" in Settings › Chinese.',
      'The app says "Loading…" while it opens, and the first card comes up sooner when you have a long history.',
      'Tone cards move on faster: answer the next tone during the green pause, or tap the card to go on at once.',
      'No Next button between the characters of a word or after a wrong tone: tap the writing area or the card, or use ›. On a keyboard, Enter or Space go on, and the arrow keys move between characters.',
      'A card you keep forgetting says "Leech" beside its kind once answered; tap it for the word\'s page, where you can suspend the card. Nothing is added under the grades any more.',
      'Radicals\' meanings show their full form again, as in "water (side form of 水)", and Export backup says so while it makes the file.',
    ],
    it: [
      'Le letture possono essere mostrate in zhuyin, o in zhuyin e pinyin insieme: «Letture in» in Impostazioni › Cinese.',
      'L’app dice «Caricamento…» mentre si apre, e la prima carta arriva prima quando hai una lunga cronologia.',
      'Le carte dei toni vanno avanti più in fretta: rispondi al tono successivo durante la pausa verde, o tocca la carta per andare subito avanti.',
      'Niente più pulsante Avanti tra i caratteri di una parola o dopo un tono sbagliato: tocca l’area di scrittura o la carta, o usa ›. Con una tastiera, Invio o Spazio vanno avanti, e le frecce passano da un carattere all’altro.',
      'Una carta che continui a dimenticare dice «Sanguisuga» accanto al suo tipo una volta risposta; toccala per la pagina della parola, dove puoi sospendere la carta. Sotto i voti non si aggiunge più niente.',
      'I significati dei radicali mostrano di nuovo la loro forma piena, come in «water (side form of 水)», ed Esporta backup lo dice mentre crea il file.',
    ],
    de: [
      'Lesungen können in Zhuyin angezeigt werden, oder in Zhuyin und Pinyin zusammen: „Lesungen in“ unter Einstellungen › Chinesisch.',
      'Die App sagt „Wird geladen…“, während sie sich öffnet, und die erste Karte kommt schneller, wenn du einen langen Verlauf hast.',
      'Tonkarten gehen schneller weiter: Beantworte den nächsten Ton schon während der grünen Pause, oder tippe auf die Karte, um sofort weiterzugehen.',
      'Kein Weiter-Knopf mehr zwischen den Zeichen eines Wortes oder nach einem falschen Ton: Tippe auf die Schreibfläche oder die Karte, oder nutze ›. Mit einer Tastatur gehen Enter oder Leertaste weiter, und die Pfeiltasten wechseln zwischen den Zeichen.',
      'Eine Karte, die du immer wieder vergisst, zeigt nach der Antwort „Problemkarte“ neben ihrer Art; tippe darauf für die Seite des Wortes, wo du die Karte aussetzen kannst. Unter den Bewertungen kommt nichts mehr hinzu.',
      'Die Bedeutungen von Radikalen zeigen wieder ihre volle Form, wie in „water (side form of 水)“, und „Sicherung exportieren“ sagt Bescheid, während die Datei erstellt wird.',
    ],
  },
  {
    id: '2026-10-25-3',
    items: [
      'Tone and pinyin cards show the meaning above them, so you know which word is asked when its characters have several readings (好 hǎo or hào). A meaning card shows the reading when you have both.',
      'Meanings above a card are cut off far less often: they take up to three lines where the screen has room, and one still too long stops after a whole meaning.',
      'On a tablet held upright, the writing area is bigger, the card sits in the middle of the screen, and the meaning above it is bigger too.',
      'A meaning card\'s answer shows more of the meaning above its learning tip.',
    ],
    it: [
      'Le carte dei toni e del pinyin mostrano il significato sopra di sé, così sai quale parola viene chiesta quando i suoi caratteri hanno più letture (好 hǎo o hào). Una carta del significato mostra la lettura quando le hai entrambe.',
      'I significati sopra una carta vengono tagliati molto meno spesso: occupano fino a tre righe dove lo schermo ha spazio, e uno ancora troppo lungo si ferma dopo un significato intero.',
      'Su un tablet tenuto in verticale, l’area di scrittura è più grande, la carta sta al centro dello schermo e anche il significato sopra è più grande.',
      'La risposta di una carta del significato mostra una parte maggiore del significato sopra il suo consiglio di studio.',
    ],
    de: [
      'Ton- und Pinyin-Karten zeigen die Bedeutung über sich, damit du weißt, welches Wort gefragt ist, wenn seine Zeichen mehrere Lesungen haben (好 hǎo oder hào). Eine Bedeutungskarte zeigt die Lesung, wenn du beide hast.',
      'Bedeutungen über einer Karte werden viel seltener abgeschnitten: Sie nehmen bis zu drei Zeilen ein, wo der Bildschirm Platz hat, und eine noch zu lange endet nach einer ganzen Bedeutung.',
      'Auf einem hochkant gehaltenen Tablet ist das Schreibfeld größer, die Karte steht in der Mitte des Bildschirms, und auch die Bedeutung darüber ist größer.',
      'Die Antwort einer Bedeutungskarte zeigt mehr von der Bedeutung über ihrem Lerntipp.',
    ],
  },
  {
    id: '2026-10-25-2',
    items: [
      'On a tone card, the tone 一 and 不 take in speech is right too: yì for 一 in 一些, bú for 不 in 不是.',
      '學 written in the mainland stroke order, left side before 爻, is recognized from the first stroke.',
      'Writing a character in the mainland stroke order no longer shows a note under the buttons; it was always accepted.',
    ],
    it: [
      'Su una carta dei toni, è giusto anche il tono che 一 e 不 prendono nel parlato: yì per 一 in 一些, bú per 不 in 不是.',
      '學 scritto nell’ordine dei tratti della Cina continentale, il lato sinistro prima di 爻, viene riconosciuto dal primo tratto.',
      'Scrivere un carattere nell’ordine dei tratti della Cina continentale non mostra più una nota sotto i pulsanti; è sempre stato accettato.',
    ],
    de: [
      'Auf einer Tonkarte ist auch der Ton richtig, den 一 und 不 beim Sprechen annehmen: yì für 一 in 一些, bú für 不 in 不是.',
      '學 in der Strichfolge des Festlands geschrieben, die linke Seite vor 爻, wird ab dem ersten Strich erkannt.',
      'Ein Zeichen in der Strichfolge des Festlands zu schreiben, zeigt keinen Hinweis unter den Knöpfen mehr; es wurde immer akzeptiert.',
    ],
  },
  {
    id: '2026-10-25',
    items: [
      'Beside "Learning tips" on a word\'s page, a small box says how far to trust the tip: ✓ when it has been checked, AI when it has not. Tap it to see what was checked.',
      'The first learning tips have had their facts about the characters checked against dictionaries, and a few tips were corrected.',
    ],
    it: [
      'Accanto a «Consigli di studio», nella pagina di una parola, un piccolo riquadro dice quanto fidarsi del consiglio: ✓ se è stato verificato, IA se no. Toccalo per vedere cosa è stato verificato.',
      'I primi consigli di studio hanno avuto i loro dati sui caratteri controllati sui dizionari, e alcuni consigli sono stati corretti.',
    ],
    de: [
      'Neben „Lerntipps“ auf der Seite eines Worts zeigt ein kleines Kästchen, wie sehr du dem Tipp trauen kannst: ✓, wenn er geprüft wurde, KI, wenn nicht. Tippe darauf, um zu sehen, was geprüft wurde.',
      'Bei den ersten Lerntipps wurden die Angaben zu den Zeichen mit Wörterbüchern abgeglichen, und einige Tipps wurden korrigiert.',
    ],
  },
  {
    id: '2026-10-24',
    items: [
      'You can bring over your study from Skritter: "Import from Skritter" in the Decks tab takes the .zip file Skritter sends you, with your whole review history.',
      'Taps on a card count at once, and the writing area is empty before each new character.',
      'On a tone card, tap a character\'s box to count its tone right or wrong, as on a writing card; also on a card you go back to.',
      'Where Chinese is left out of a writing card\'s meaning, a small gray box stands in its place.',
      'Writing: strokes are shrunk to fit far less often, the top of 辶 can be written in one stroke (隨, 這), and starting the wrong character no longer makes the app expect a tiny one.',
      'A shorter hold shows the next stroke, which now flashes more slowly; pulling down on a card no longer reloads the page.',
    ],
    it: [
      'Puoi portare qui il tuo studio da Skritter: «Importa da Skritter» nella scheda Mazzi prende il file .zip che Skritter ti invia, con tutta la cronologia dei ripassi.',
      'I tocchi su una carta contano subito, e l’area di scrittura è vuota prima di ogni nuovo carattere.',
      'Su una carta dei toni, tocca il riquadro di un carattere per contare il suo tono giusto o sbagliato, come su una carta di scrittura; anche su una carta a cui torni.',
      'Dove il cinese è omesso dal significato di una carta di scrittura, al suo posto c’è un piccolo riquadro grigio.',
      'Scrittura: i tratti vengono rimpiccioliti molto meno spesso, la parte alta di 辶 si può scrivere in un tratto (隨, 這), e iniziare il carattere sbagliato non fa più aspettare all’app un carattere minuscolo.',
      'Basta tenere premuto meno a lungo per vedere il tratto successivo, che ora lampeggia più lentamente; tirare giù su una carta non ricarica più la pagina.',
    ],
    de: [
      'Du kannst dein Lernen aus Skritter mitnehmen: „Aus Skritter importieren“ im Tab Stapel nimmt die .zip-Datei, die Skritter dir schickt, mit deinem ganzen Wiederholungsverlauf.',
      'Tipps auf eine Karte zählen sofort, und das Schreibfeld ist vor jedem neuen Zeichen leer.',
      'Auf einer Tonkarte tippst du auf das Kästchen eines Zeichens, um seinen Ton als richtig oder falsch zu zählen, wie auf einer Schreibkarte; auch auf einer Karte, zu der du zurückgehst.',
      'Wo in der Bedeutung einer Schreibkarte Chinesisch ausgelassen ist, steht ein kleines graues Kästchen.',
      'Schreiben: Striche werden viel seltener verkleinert, der obere Teil von 辶 kann in einem Strich geschrieben werden (隨, 這), und ein falsch begonnenes Zeichen lässt die App kein winziges mehr erwarten.',
      'Ein kürzeres Halten zeigt den nächsten Strich, der jetzt langsamer aufleuchtet; Herunterziehen auf einer Karte lädt die Seite nicht mehr neu.',
    ],
  },
  {
    id: '2026-10-23',
    items: [
      'Importing a big backup no longer freezes slower phones and tablets. The panel counts what has been saved; keep the app open until it is done.',
      'If an import is cut off halfway, the app says so when it next opens, so you can import the backup again.',
    ],
    it: [
      'Importare un backup grande non blocca più telefoni e tablet più lenti. Il pannello conta ciò che è stato salvato; tieni l’app aperta finché non ha finito.',
      'Se un’importazione si interrompe a metà, l’app lo dice alla prossima apertura, così puoi importare di nuovo il backup.',
    ],
    de: [
      'Eine große Sicherung zu importieren, legt langsamere Handys und Tablets nicht mehr lahm. Das Fenster zählt mit, was gespeichert ist; lass die App offen, bis es fertig ist.',
      'Bricht ein Import mittendrin ab, sagt die App es beim nächsten Öffnen, damit du die Sicherung noch einmal importieren kannst.',
    ],
  },
  {
    id: '2026-10-22-2',
    items: [
      'The app can now be used in Italian or German: choose in Settings › Look and sound › Language. Until you choose, it follows your browser\'s language.',
      'The translations are new. If something reads oddly, please tell us with Send feedback, in the menu.',
    ],
    it: [
      'Ora puoi usare l’app in italiano o in tedesco: scegli in Impostazioni › Aspetto e suono › Lingua. Finché non scegli, segue la lingua del tuo browser.',
      'Le traduzioni sono nuove. Se qualcosa suona strano, faccelo sapere con «Invia un commento», nel menu.',
    ],
    de: [
      'Die App gibt es jetzt auf Italienisch und Deutsch: Wähle unter Einstellungen › Aussehen und Ton › Sprache. Bis du wählst, folgt sie der Sprache deines Browsers.',
      'Die Übersetzungen sind neu. Wenn dir etwas seltsam vorkommt, sag es uns mit „Feedback senden“ im Menü.',
    ],
  },
  {
    id: '2026-10-22',
    items: [
      'Opening Review with many cards to do, you can review all of them or a set number, such as 50, and Review stops after that many. Settings › Daily study can switch this off.',
      'On a writing card the meaning is bold and sits just above the writing area, so it is plain what to write. Chinese in a meaning is left out there, so it can\'t be mistaken for the answer.',
      'Answered cards show the word, its pinyin and its meaning in that order, bigger than the learning tip under them.',
      'On a dictionary word\'s page, "Add to my words" is always at the bottom, apart from the button for adding the example sentence.',
      'A list of words can be just the characters, one per line: the pinyin and meaning are filled in from the dictionary.',
      'New settings: hide the number of mistakes while writing, and the OpenDyslexic font.',
      '"Show outline" in Review now lasts for one character only.',
      'Counts say "1 word" instead of "1 words", and a few other small fixes.',
    ],
  },
  {
    id: '2026-10-21-3',
    items: [
      'More learning notes were checked and corrected by a native speaker.',
    ],
  },
  {
    id: '2026-10-21-2',
    items: [
      'Changed your mind about a grade? Tap ‹ on a new card (or "Back to the last card" at the end of Review) to see your last 10 cards, with your own handwriting, and change the grade.',
      'Between the characters of a word, "missed" and "right" buttons let you correct the app if it judged a character wrong.',
      'Sentences show their meaning and the sentence with its gap on separate lines, so the gap is never cut off.',
      'The character you\'re on keeps its blue outline after it has turned green or red, and a tap goes on after practicing one again.',
      'Anki imports read real shared decks and textbooks much better: the deck\'s own meanings, its sentences as sentences, and a summary to check before importing.',
    ],
  },
  {
    id: '2026-10-21',
    items: [
      'New to Chinese? "Basics of Chinese" in the menu explains characters, pinyin and tones, with sounds to listen to, and how the app teaches.',
      'Tone cards have a "What are tones?" link for your first few.',
      'Settings is now at the bottom of the menu.',
      'More learning notes were checked and corrected by a native speaker.',
    ],
  },
  {
    id: '2026-10-20',
    items: [
      'Clearing a character with a swipe up now takes a quick flick, so a slow line upward counts as a stroke.',
      'Just-learned words come back in Review with their kinds of cards mixed, and Review says when a word\'s other cards are waiting.',
      'The tone card shows the five tone marks, so it\'s clear what to draw.',
      'On a tablet held sideways, the grade buttons sit at the bottom beside the card, bigger and easier to reach.',
      'New in Settings › Daily study: "Grade buttons" can be just Wrong and Right.',
    ],
  },
  {
    id: '2026-10-19',
    items: [
      'Bring your decks over from Anki, with their schedules: "+ New / import deck" in Decks.',
      'Streaks: review 10 cards or learn 2 words a day to keep yours growing. A small note while you study, the rest when you pause. You can turn streaks off in Settings.',
      'A new Progress tab in the menu: your cards, the days you studied, time spent, and the words and characters you know.',
      'With no words yet, Review offers a level to start from, one tap from your first lesson.',
      'Settings now says where your words are kept and how to keep them safe, with the steps for iPhone, iPad and Mac.',
      'The dark look\'s green is calmer: more jade, less mint.',
    ],
  },
  {
    id: '2026-10-18-2',
    items: [
      'Learning a word is calmer: once a step is written, only the button to go on stays, with "Practice again" under it.',
      'After you answer a card, "About this word" is now at the bottom of the card itself, on every kind of card.',
      'The reminder to keep your words safe is shorter.',
    ],
  },
  {
    id: '2026-10-18',
    items: [
      'From now on, this list shows what has changed each time the app is updated.',
      'Send feedback is now in the menu: tell us about anything broken, confusing or missing.',
    ],
  },
];

// The entries newer than the one with the id `seen`, newest first: what came
// out since the app was last opened on this device, however many releases
// that is. With no `seen` (never shown on this device) or one no longer in
// the list, every entry is new.
export function changesSince(changes, seen) {
  const index = changes.findIndex((entry) => entry.id === seen);
  return index === -1 ? changes : changes.slice(0, index);
}

// "October 18, 2026" from "2026-10-18" (or "2026-10-18-2"). Built from the
// numbers, not by handing the text to Date, which would read it as midnight
// in London and could show the day before.
export function changeDate(id) {
  const [year, month, day] = id.split('-').map(Number);
  return formatDate(new Date(year, month - 1, day), { year: 'numeric', month: 'long', day: 'numeric' });
}
