(async function() {
    console.log("🚀 Начинаем парсинг книги с титульным листом и оглавлением...");

    const existing = document.getElementById('my-pdf-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'my-pdf-overlay';
    overlay.style.cssText = 'position: absolute; top:0; left:0; width: 100%; min-height: 100vh; z-index: 99999999; background: white; color: black; font-size: 21px; font-family: Georgia, serif; line-height: 1.6; padding: 40px; box-sizing: border-box; text-align: left; isolation: isolate; overflow-y: auto; scroll-behavior: smooth;';
    
    // Стили для корректной печати титульника, оглавления и текста
    const printStyles = document.createElement('style');
    printStyles.innerHTML = `
        @media print {
            body, html { margin: 0; padding: 0; box-shadow: none; background: white; }
            #my-pdf-overlay { position: relative !important; overflow: visible !important; padding: 0 !important; width: 100% !important; font-size: 14pt !important; }
            #my-pdf-overlay > div { max-width: 100% !important; margin: 0 !important; padding: 0 !important; }
            
            /* Заголовки */
            #my-pdf-overlay h1 { font-size: 20pt !important; margin-top: 1cm !important; margin-bottom: 0.5cm !important; page-break-after: avoid; }
            #my-pdf-overlay h2 { font-size: 18pt !important; margin-top: 0.8cm !important; margin-bottom: 0.4cm !important; page-break-after: avoid; }
            #my-pdf-overlay h3 { font-size: 16pt !important; margin-top: 0.6cm !important; margin-bottom: 0.3cm !important; page-break-after: avoid; }
            
            /* Текст */
            #my-pdf-overlay p { margin-bottom: 0.3cm !important; text-indent: 1.2cm; text-align: justify; widows: 2; orphans: 2; }
            
            /* Секции */
            .page-break-before { break-before: page; page-break-before: always; }
            .page-break-after { break-after: page; page-break-after: always; }
            
            /* Оглавление */
            .toc-item { text-decoration: none; color: black; display: block; margin-bottom: 6px; page-break-inside: avoid; }
            
            #parser-progress { display: none !important; }
            @page { margin: 2cm; size: A4 portrait; }
            img, video { max-width: 100% !important; height: auto !important; page-break-inside: avoid; display: block; margin: 0 auto; }
        }
    `;
    document.head.appendChild(printStyles);

    const progressBox = document.createElement('div');
    progressBox.id = 'parser-progress';
    progressBox.style.cssText = 'position: fixed; top: 20px; right: 20px; background: #ffeaa7; padding: 15px; border: 2px solid #fdcb6e; border-radius: 8px; font-family: sans-serif; font-weight: bold; font-size: 14px; color: black; box-shadow: 0 4px 10px rgba(0,0,0,0.2); z-index: 999999999;';
    progressBox.innerText = 'Инициализация...';
    document.body.appendChild(progressBox);

    const contentBox = document.createElement('div');
    contentBox.style.cssText = 'max-width: 800px; margin: 0 auto; background: white; padding-bottom: 100px;';
    overlay.appendChild(contentBox);
    document.documentElement.appendChild(overlay);

    const API_BASE = "https://mb4rdr.mb4-cms.ru/api/3.0/mb4rdr-bff/retrieve";
    const headers = { 
        'Content-Type': 'application/json', 
        'Authorization': `Bearer ${reader_access_token}` 
    };

    function updateProgress(text) {
        progressBox.innerText = text;
        console.log(text);
    }

    // Чистит HTML-мусор в заголовках: <p>...</p>, <span>, <i>, &nbsp; и прочие сущности.
    // Логику парсинга не трогает — используется только для текстовых заголовков из API.
    function cleanText(raw) {
        if (!raw) return '';
        const tmp = document.createElement('div');
        tmp.innerHTML = String(raw);
        let text = tmp.textContent || '';
        text = text.replace(/&nbsp;/gi, ' ')           // сущность, оставшаяся как текст (&amp;nbsp;)
                    .replace(/&[a-z#0-9]+;/gi, ' ')   // прочие html-сущности (&amp;ndash; и т.п.)
                    .replace(/\u00A0/g, ' ')           // реальный неразрывный пробел -> обычный
                    .replace(/\s+/g, ' ')              // схлопываем двойные пробелы
                    .trim();
        return text;
    }

    try {
        updateProgress("🔄 Запрашиваем информацию о книге...");
        
        // 1. Получаем стартовые данные (Титульник + Оглавление)
        const bookResponse = await fetch(`${API_BASE}/book-data/json`, {
            method: 'POST', headers, body: JSON.stringify({ id: reader_book })
        }).then(r => r.json());

        // Название книги — для <title> экспортируемого HTML и имени файла
        let bookTitle = cleanText(bookResponse.title) || 'StudentLibrary Export';

        // --- СОЗДАНИЕ ТИТУЛЬНОГО ЛИСТА ---
        if (bookResponse.book_title_data) {
            const getTagInfo = (tag) => {
                const item = bookResponse.book_title_data.find(d => d.tag === tag);
                return item ? item.value : '';
            };

            const titlePage = document.createElement('div');
            // Делаем разрыв страницы после титульника!
            titlePage.className = 'page-break-after'; 
            titlePage.style.cssText = 'display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 80vh; text-align: center; padding: 40px 20px;';

            const authors = cleanText(getTagInfo('authors'));
            const title = cleanText(getTagInfo('title')) || bookResponse.title;
            // Уточняем название книги из титульных данных
            if (title) bookTitle = title;
            const publisher = cleanText(getTagInfo('publisher'));
            const year = cleanText(getTagInfo('year'));
            const isbn = cleanText(getTagInfo('isbn'));
            const bibliograpy = getTagInfo('bibliography');
            const annotation = getTagInfo('annotation');

            let titleHTML = '';
            
            // Если есть обложка
            if (bookResponse.avatar_locator) {
                const coverUrl = `https://www.studentlibrary.ru/${bookResponse.avatar_locator}`;
                titleHTML += `<img src="${coverUrl}" style="max-height: 350px; margin-bottom: 30px; box-shadow: 0 4px 15px rgba(0,0,0,0.1); border: 1px solid #eee;">`;
            }

            if (authors) titleHTML += `<div style="font-size: 23px; margin-bottom: 20px; color: #555;">${authors}</div>`;
            if (title) titleHTML += `<h1 style="font-size: 42px; margin: 0 0 40px 0; font-weight: bold; line-height: 1.2;">${title}</h1>`;
            
            titleHTML += `<div style="margin-top: auto; font-size: 19px; color: #555;">`;
            if (publisher) titleHTML += `<div>${publisher}</div>`;
            if (year) titleHTML += `<div>${year} г.</div>`;
            titleHTML += `</div>`;

            titlePage.innerHTML = titleHTML;
            contentBox.appendChild(titlePage);

            // --- БИБЛИОГРАФИЯ И АННОТАЦИЯ (Вторая страница) ---
            if (bibliograpy || annotation || isbn) {
                const infoPage = document.createElement('div');
                infoPage.className = 'page-break-after';
                infoPage.style.cssText = 'font-size: 17px; text-align: justify; padding: 40px; background: #fff; margin-top: 20px; line-height: 1.6;';
                
                let infoHTML = '';
                if (isbn) infoHTML += `<p><strong>ISBN:</strong> ${isbn}</p>`;
                if (bibliograpy) infoHTML += `<p><strong>Библиографическая запись:</strong><br>${bibliograpy}</p>`;
                if (annotation) infoHTML += `<p style="margin-top: 20px;"><strong>Аннотация:</strong><br>${annotation}</p>`;
                
                infoPage.innerHTML = infoHTML;
                contentBox.appendChild(infoPage);
            }
        }

        // --- ОГЛАВЛЕНИЕ ---
        const chapters = bookResponse.toc?.content || [];
        if (chapters.length === 0) throw new Error("Не удалось найти список глав.");
        
        updateProgress(`📚 Найдено глав: ${chapters.length}`);

        const tocContainer = document.createElement('div');
        tocContainer.className = 'page-break-after';
        tocContainer.style.cssText = 'padding: 20px; margin-bottom: 40px;';
        tocContainer.innerHTML = '<h1 style="text-align: center; margin-bottom: 30px; font-size: 33px;">Оглавление</h1>';
        
        const tocList = document.createElement('div');
        tocList.style.cssText = 'line-height: 1.6; font-size: 19px;';
        tocContainer.appendChild(tocList);
        contentBox.appendChild(tocContainer);

        // Уровень подзаголовка — это глубина вложенности в дереве toc.body,
        // а не длина locator: у «2.1» и «2.1.1» locator одинаковой длины.
        function extractHeaders(bodyArray, targetMap, depth) {
            bodyArray.forEach(item => {
                if (item.locator && item.head) {
                    const parts = item.locator.split('/');
                    const tabNumber = parts[parts.length - 1]; 
                    if (!targetMap[tabNumber]) targetMap[tabNumber] = [];
                    targetMap[tabNumber].push({ text: item.head, level: depth }); 
                }
                if (item.body && item.body.length > 0) {
                    extractHeaders(item.body, targetMap, depth + 1);
                }
            });
        }

        const parserDiv = document.createElement('div');

        // --- ПАРСИНГ ГЛАВ ---
        for (let i = 0; i < chapters.length; i++) {
            const chap = chapters[i];
            
            const tabsConfResponse = await fetch(`${API_BASE}/doctabs/json`, {
                method: 'POST', headers, body: JSON.stringify({ book_id: reader_book, id: chap.id })
            }).then(r => r.json());

            const tabs = tabsConfResponse.tabs || [];
            
            const chapterTitleText = cleanText(tabsConfResponse.title) || `Глава ${i + 1}`;
            const chapterAnchor = `chap-${i}`;

            // Ссылка в оглавление
            const tocItem = document.createElement('a');
tocItem.href = `#${chapterAnchor}`;
tocItem.className = 'toc-item';
tocItem.textContent = chapterTitleText;
tocList.appendChild(tocItem);

            const subHeadersMap = {};
            let minSubLevel = Infinity;   // минимальный уровень подзаголовков главы -> h2
            if (tabsConfResponse.toc && tabsConfResponse.toc.body) {
                extractHeaders(tabsConfResponse.toc.body, subHeadersMap, 0);
                Object.values(subHeadersMap).flat().forEach(h => {
                    if (h.level < minSubLevel) minSubLevel = h.level;
                });
            }

            // Тексты заголовков, которые мы выводим сами из оглавления.
            // API вкладывает эти же заголовки в HTML вкладок (div.head_of_sect*) —
            // их надо убирать, чтобы не дублировать.
            const emittedHeadings = new Set([cleanText(chapterTitleText)]);
            Object.values(subHeadersMap).flat().forEach(h => {
                emittedHeadings.add(cleanText(h.text));
            });

            // Вывод Заголовка Главы
            const chapTitleEl = document.createElement('h1'); 
            chapTitleEl.id = chapterAnchor;
            // Класс page-break-before переносит каждую новую главу на новый лист при печати
            chapTitleEl.className = 'page-break-before';
            chapTitleEl.style.cssText = 'margin-top: 60px; font-size: 30px; border-bottom: 2px solid #ccc; padding-bottom: 10px; margin-bottom: 30px;';
            chapTitleEl.innerText = chapterTitleText;
            contentBox.appendChild(chapTitleEl);
            
            // Вывод подзаголовков и текста
            for (let j = 0; j < tabs.length; j++) {
                const tabId = tabs[j].tab;
                updateProgress(`⏳ Скачиваем... Глава ${i + 1} из ${chapters.length} (блок ${j + 1}/${tabs.length})`);
                
                if (subHeadersMap[tabId]) {
                    subHeadersMap[tabId].forEach(subHead => {
                        // Минимальный уровень подзаголовков — h2 (2.1, 2.2),
                        // вложенные уровни — h3 (2.1.1, 2.1.2 и т.д.)
                        const isH2 = subHead.level === minSubLevel;
                        const subHeadEl = document.createElement(isH2 ? 'h2' : 'h3');
                        subHeadEl.style.cssText = isH2
                            ? 'margin-top: 45px; margin-bottom: 18px; font-size: 25px; font-weight: bold; color: #222; border-bottom: 1px solid #ddd; padding-bottom: 6px;'
                            : 'margin-top: 35px; margin-bottom: 15px; font-size: 23px; font-weight: bold; color: #333;';
                        subHeadEl.innerText = cleanText(subHead.text);
                        contentBox.appendChild(subHeadEl);
                    });
                }

                const contentResponse = await fetch(`${API_BASE}/doctab/json`, {
                    method: 'POST', headers, body: JSON.stringify({ book_id: reader_book, id: chap.id, tab: tabId })
                }).then(r => r.json());
                
                const textNodes = contentResponse.tabs || contentResponse.abs || [];
                
                if (textNodes.length > 0) {
                    const htmlChunk = textNodes.map(a => a.html).join(' ');
                    
                    if (htmlChunk && htmlChunk.trim() !== '') {
                        // &nbsp; -> обычный пробел, чтобы не мешал переносам строк в PDF
                        parserDiv.innerHTML = htmlChunk.replace(/&nbsp;/gi, ' ');
                        
                        // Убираем заголовки, которые API вкладывает в HTML вкладок
                        // (div.head_of_sect1/2/...): мы уже вывели их сами из оглавления.
                        Array.from(parserDiv.querySelectorAll('div')).forEach(div => {
                            if (/^head_of_sect/i.test(div.getAttribute('class') || '') ||
                                (div.className && String(div.className).match(/^head_of_sect/i))) {
                                const divText = cleanText(div.innerText);
                                if (emittedHeadings.has(divText)) {
                                    // Дубль уже выведенного заголовка — удаляем
                                    div.remove();
                                } else {
                                    // Неожиданный заголовок из вкладки: терять нельзя,
                                    // конвертируем в h3, чтобы иерархия сохранилась
                                    const h3 = document.createElement('h3');
                                    h3.style.cssText = 'margin-top: 35px; margin-bottom: 15px; font-size: 23px; font-weight: bold; color: #333;';
                                    h3.innerText = divText;
                                    div.replaceWith(h3);
                                }
                            }
                        });
                        
                        // Подписи к видео/медиа-объектам (a.obj-x11-a): href="" — битая ссылка,
                        // а класс срежется ниже, поэтому ставим маркер и оформим подпись позже
                        Array.from(parserDiv.querySelectorAll('a')).forEach(a => {
                            if (/obj-x11/i.test(a.getAttribute('class') || '')) {
                                a.setAttribute('data-caption', '1');
                                a.removeAttribute('href');
                            }
                        });

                        const allEls = parserDiv.querySelectorAll('*');
                        allEls.forEach(el => {
                            const tag = el.tagName.toLowerCase();
                            if (tag === 'img' || tag === 'video') {
                                // Картинки и видео оформляем как иллюстрации, стили не срезаем
                                el.style.cssText = 'max-width: 100%; height: auto; display: block; margin: 20px auto; border-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);';
                            } else {
                                el.removeAttribute('style');
                            }
                            el.removeAttribute('class');
                            el.removeAttribute('id');
                            if (el.tagName.toLowerCase() === 'div' && el.innerText.trim() === '' && el.childNodes.length === 0) {
                                el.remove();
                            }
                        });

                        // Оформление текста (шрифт + абзацы)
                        Array.from(parserDiv.querySelectorAll('p')).forEach(p => {
                            p.style.marginBottom = '12px';
                            p.style.textIndent = '30px';
                            p.style.textAlign = 'justify';
                        });

                        // Подписи к видео («Видео 1.1. …»): центрируем, курсив, без красной строки
                        Array.from(parserDiv.querySelectorAll('a[data-caption]')).forEach(a => {
                            a.removeAttribute('data-caption');
                            a.style.cssText = 'display: block; text-align: center; text-decoration: none; color: #555; margin: 10px 0 25px;';
                            const p = a.querySelector('p');
                            if (p) p.style.cssText = 'text-align: center; text-indent: 0; font-style: italic; font-size: 0.9em; color: #555; margin: 0;';
                        });

                        Array.from(parserDiv.childNodes).forEach(node => {
                            contentBox.appendChild(node.cloneNode(true));
                        });
                    }
                }
                
                await new Promise(res => setTimeout(res, 150));
            }
        }

        updateProgress("✅ Сборник успешно сформирован!");
        
        // Скрываем сайт
        Array.from(document.body.children).forEach(child => {
            if (child.id !== 'my-pdf-overlay' && child.id !== 'parser-progress' && child.tagName !== 'STYLE') {
                child.style.display = 'none';
            }
        });
        document.body.style.overflow = 'hidden';

async function downloadStandaloneHtml() {
    // Название книги (очищенное) — для <title>, имени HTML-файла и имён видео-файлов
    const fileTitle = cleanText(bookTitle) || 'StudentLibrary Export';
    // Экранируем HTML-сущности для <title>
    const escTitle = fileTitle.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    // Убираем символы, недопустимые в имени файла
    const safeFileName = fileTitle.replace(/[\\/:*?"<>|]/g, '_').trim();
    // Для имён видео-файлов дополнительно убираем пробелы — такие ссылки
    // безопаснее при упаковке в EPUB
    const safeMediaName = (safeFileName || 'book').replace(/\s+/g, '_');

    // Генерирует постер-кадр (data URL) из видео-blob'а: ролик проматывается
    // до ~2-й секунды, кадр снимается через <canvas>. Постер нужен как превью
    // в браузере и как fallback для читалок, не умеющих проигрывать <video>.
    function makeVideoPoster(blob) {
        return new Promise((resolve, reject) => {
            const objUrl = URL.createObjectURL(blob);
            const v = document.createElement('video');
            v.muted = true;
            v.preload = 'auto';
            v.src = objUrl;

            const cleanup = () => { try { URL.revokeObjectURL(objUrl); } catch (e) {} };
            const timer = setTimeout(() => { cleanup(); reject(new Error('Таймаут создания постера')); }, 20000);

            v.addEventListener('loadedmetadata', () => {
                const t = (isFinite(v.duration) && v.duration > 0) ? Math.min(2, v.duration / 4) : 0.01;
                v.currentTime = Math.max(0.01, t);
            }, { once: true });

            v.addEventListener('seeked', () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = v.videoWidth || 640;
                    canvas.height = v.videoHeight || 360;
                    canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
                    clearTimeout(timer);
                    cleanup();
                    resolve(canvas.toDataURL('image/jpeg', 0.85));
                } catch (e) {
                    clearTimeout(timer);
                    cleanup();
                    reject(e);
                }
            }, { once: true });

            v.addEventListener('error', () => {
                clearTimeout(timer);
                cleanup();
                reject(new Error('Не удалось загрузить видео для постера'));
            }, { once: true });
        });
    }

    const images = Array.from(contentBox.querySelectorAll('img'));

    if (images.length > 0) {
        updateProgress(`🖼️ Встраиваем изображения (0/${images.length})...`);
        let converted = 0;

        for (const img of images) {
            try {
                const src = img.getAttribute('src');
                // Пропускаем уже встроенные и пустые
                if (!src || src.startsWith('data:')) continue;

                const response = await fetch(src, {
                    credentials: 'include',   // передаём куки сессии
                    headers: { 'Authorization': `Bearer ${reader_access_token}` }
                });

                if (!response.ok) continue;

                const blob = await response.blob();
                const dataUrl = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onloadend = () => resolve(reader.result);
                    reader.onerror   = reject;
                    reader.readAsDataURL(blob);
                });

                img.src = dataUrl;          // заменяем URL на base64
                converted++;
                updateProgress(`🖼️ Встраиваем изображения (${converted}/${images.length})...`);
            } catch (e) {
                console.warn('Не удалось встроить изображение:', img.getAttribute('src'), e);
            }
        }
    }

    // --- ВИДЕО ---
    // Каждый ролик скачивается отдельным файлом (.mp4), а в HTML ставится
    // относительная ссылка на него: при упаковке в EPUB3 файлы кладутся в
    // архив рядом с текстом. Внутрь <video> дополнительно вкладывается
    // постер-кадр (base64) — читалки, не умеющие проигрывать видео,
    // покажут хотя бы кадр вместо пустого места.
    // Все перезаписи <video> делаем в отсоединённом клоне: media-элемент вне
    // документа не начинает загрузку ресурса, поэтому замена src на
    // относительное имя файла не порождает битый запрос (404) к текущему
    // сайту из живой страницы-оверлея. Видео в оверлее остаётся рабочим.
    const exportBox = contentBox.cloneNode(true);
    const videos = Array.from(exportBox.querySelectorAll('video'));
    let videoDone = 0;

    for (let vi = 0; vi < videos.length; vi++) {
        const videoEl = videos[vi];
        updateProgress(`🎬 Скачиваем видео (${vi + 1}/${videos.length})...`);
        try {
            // Источники в порядке предпочтения: mp4 -> ogg (flv браузеры не воспроизводят)
            const sources = Array.from(videoEl.querySelectorAll('source'))
                .map(s => ({ src: s.getAttribute('src'), type: (s.getAttribute('type') || '').toLowerCase() }))
                .filter(s => s.src)
                .sort((a, b) => {
                    const rank = s => s.type.includes('mp4') ? 0 : (s.type.includes('ogg') ? 1 : 2);
                    return rank(a) - rank(b);
                });

            // Если у <video> задан собственный src — тоже учитываем как запасной
            const ownSrc = videoEl.getAttribute('src');
            if (ownSrc) sources.push({ src: ownSrc, type: '' });

            let blob = null;
            for (const candidate of sources) {
                try {
                    const resp = await fetch(candidate.src, {
                        credentials: 'include',   // передаём куки сессии
                        headers: { 'Authorization': `Bearer ${reader_access_token}` }
                    });
                    if (!resp.ok) continue;
                    const candidateBlob = await resp.blob();
                    if (candidateBlob && candidateBlob.size > 0) { blob = candidateBlob; break; }
                } catch (e) { /* пробуем следующий источник */ }
            }

            if (!blob) {
                console.warn('Не удалось скачать видео, источники:', sources.map(s => s.src));
                continue;
            }

            // Расширение по MIME-типу ответа
            const mime = (blob.type || '').toLowerCase();
            const ext = mime.includes('ogg') ? '.ogv' : '.mp4';
            const videoFileName = `${safeMediaName}_video_${String(vi + 1).padStart(2, '0')}${ext}`;

            // Постер-кадр — превью и страховка для читалок без поддержки видео
            let posterDataUrl = null;
            try {
                posterDataUrl = await makeVideoPoster(blob);
            } catch (e) {
                console.warn('Не удалось создать постер-кадр видео:', e);
            }

            // Переписываем <video>: относительная ссылка на файл, лежащий рядом с HTML
            Array.from(videoEl.querySelectorAll('source')).forEach(s => s.remove());
            videoEl.setAttribute('src', videoFileName);
            videoEl.setAttribute('controls', '');
            videoEl.setAttribute('preload', 'metadata');
            if (posterDataUrl) {
                videoEl.setAttribute('poster', posterDataUrl);
                // Fallback-контент: браузеры с поддержкой видео его НЕ показывают,
                // а EPUB-читалки, игнорирующие <video>, отрисуют кадр вместо пустоты
                const fallbackImg = document.createElement('img');
                fallbackImg.src = posterDataUrl;
                fallbackImg.alt = 'Кадр из видео';
                fallbackImg.style.cssText = 'max-width: 100%; height: auto; display: block; margin: 0 auto;';
                videoEl.appendChild(fallbackImg);
            }

            // Скачиваем сам ролик отдельным файлом (кладём рядом с HTML — для EPUB)
            const fileUrl = URL.createObjectURL(blob);
            const vlink = document.createElement('a');
            vlink.href = fileUrl;
            vlink.download = videoFileName;
            vlink.click();
            setTimeout(() => URL.revokeObjectURL(fileUrl), 120000);
            await new Promise(res => setTimeout(res, 500));

            videoDone++;
        } catch (e) {
            console.warn('Ошибка при обработке видео:', e);
        }
    }

    if (videos.length > 0) {
        updateProgress(`🎬 Видео обработано: ${videoDone}/${videos.length}`);
    }

    // Дальше всё как раньше — exportBox (клон contentBox) уже содержит
    // base64-картинки и переписанные ссылки на видео-файлы
    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escTitle}</title>
<style>
body { font-family: Georgia, serif; font-size: 14pt; line-height: 1.5; color: black; }
p { text-indent: 1.2cm; text-align: left; white-space: normal; hyphens: none; }
a { color: black; text-decoration: none; }
.toc-item { display: block; margin-bottom: 6px; }
.page-break-before { page-break-before: always; break-before: page; }
.page-break-after  { page-break-after:  always; break-after:  page; }
h1, h2, h3 { page-break-after: avoid; break-after: avoid; }
img { max-width: 100%; height: auto; display: block; margin: 0 auto; }
video { max-width: 100%; height: auto; display: block; margin: 20px auto; }
@page { margin: 2cm; size: A4 portrait; }
</style>
</head>
<body>${exportBox.innerHTML}</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${safeFileName || 'studentlibrary-book'}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

await downloadStandaloneHtml();   // <-- await вместо обычного вызова

        setTimeout(() => { document.getElementById('parser-progress').style.display = 'none'; }, 4000);
        console.log("🎉 Готово! Жми Ctrl+P и сохраняй в PDF.");

    } catch(e) {
         console.error(e);
         updateProgress("❌ Ошибка парсинга. Разверни ошибку в консоли.");
    }
})();

