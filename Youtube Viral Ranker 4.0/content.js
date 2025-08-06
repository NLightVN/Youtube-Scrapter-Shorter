// ============================================================================
// YouTube Viral Scraper & Sorter - Content Script (Final Logic)
// ============================================================================

let isScraping = false;
let maxVideosToScrape = 100;
let videoData = [];
const processedLinks = new Set();
let observer = null;
let endDetectionTimeout = null;
let statusMessage = "Sẵn sàng để quét.";

function sendMessageToPopup(action, data) {
    try {
        chrome.runtime.sendMessage({ action, ...data });
    } catch (e) {
        if (isScraping) {
            console.warn("Popup không mở, tự động dừng quá trình quét.");
            stopScraping();
        }
    }
}

// --- HÀM PARSENUMBER PHIÊN BẢN CUỐI CÙNG (THEO LOGIC MỚI) ---
function parseNumber(text) {
    if (!text) return 0;

    // 1. Chuẩn hóa: Đổi dấu phẩy thành chấm và chuyển thành chữ thường
    const standardizedText = text.toLowerCase().replace(/,/g, '.');

    // 2. Tách số và phần còn lại bằng Regular Expression
    //    - (\d+\.?\d*): Tìm một chuỗi số (có thể có dấu chấm thập phân)
    //    - (.*): Lấy tất cả phần còn lại
    const match = standardizedText.match(/^(\d+\.?\d*)(.*)/);

    if (!match) return 0; // Không tìm thấy số ở đầu

    const numberPartString = match[1]; // Ví dụ: "776" hoặc "2.5"
    const remainingText = match[2].trim(); // Ví dụ: "lượt xem" hoặc "n lượt đăng ký"
    
    const numberPart = parseFloat(numberPartString);
    if (isNaN(numberPart)) return 0;

    // 3. Áp dụng logic bạn đề xuất
    let multiplier = 1;
    if (remainingText.startsWith('tr') || remainingText.startsWith('m')) {
        multiplier = 1000000;
    } else if (remainingText.startsWith('n') || remainingText.startsWith('k')) {
        multiplier = 1000;
    }
    
    return Math.round(numberPart * multiplier);
}


// --- Logic Quét chính ---
function scrapeAndContinue() {
    if (!isScraping) return;
    
    clearTimeout(endDetectionTimeout);

    document.querySelectorAll('ytd-video-renderer').forEach(video => {
        const titleElement = video.querySelector('#video-title');
        if (!titleElement) return;
        const link = 'https://www.youtube.com' + titleElement.getAttribute('href');
        if (processedLinks.has(link)) return;

        const subsContainer = video.querySelector('div[data-tip-message="Được phát triển bởi vidIQ"]');
        const viewsElement = Array.from(video.querySelectorAll('span.inline-metadata-item'))
                                 .find(span => span.textContent.includes('lượt xem') || span.textContent.toLowerCase().includes('views'));
        if (viewsElement && subsContainer) {
            processedLinks.add(link);
            const views = parseNumber(viewsElement.textContent);
            const subs = parseNumber(subsContainer.textContent);

            if (views > 0 && subs > 0) {
                videoData.push({
                    title: titleElement.getAttribute('title'),
                    link, views, subs,
                    viralScore: Math.round((views * views) / subs)
                });
            }
        }
    });

    videoData.sort((a, b) => b.viralScore - a.viralScore);
    sendMessageToPopup('updateResults', { data: [...videoData] });
    statusMessage = `Đang quét... Đã tìm thấy ${videoData.length} / ${maxVideosToScrape} video.`;
    sendMessageToPopup('updateStatus', { message: statusMessage });

    if (videoData.length >= maxVideosToScrape) {
        stopScraping(`Hoàn thành! Đã đạt tới giới hạn ${maxVideosToScrape} video.`);
        return;
    }

    document.documentElement.scrollTo(0, document.documentElement.scrollHeight);

    endDetectionTimeout = setTimeout(() => {
        if (isScraping) {
            stopScraping(`Hoàn thành! Đã quét hết kết quả tìm kiếm (${videoData.length} video).`);
        }
    }, 5000);
}

// --- Hàm Điều khiển ---
function startScraping(maxVideos) {
    if (isScraping) return;
    
    isScraping = true;
    maxVideosToScrape = maxVideos;
    videoData = [];
    processedLinks.clear();
    statusMessage = "Khởi động quét...";

    const targetNode = document.querySelector('ytd-section-list-renderer #contents');
    if (!targetNode) {
        stopScraping("Lỗi: Không tìm thấy vùng chứa kết quả của YouTube.");
        return;
    }

    const config = { childList: true, subtree: true };
    observer = new MutationObserver((mutationsList, observer) => {
        for(const mutation of mutationsList) {
            if (mutation.addedNodes.length > 0) {
                scrapeAndContinue();
                return;
            }
        }
    });
    observer.observe(targetNode, config);

    scrapeAndContinue();
}

function stopScraping(message) {
    if (!isScraping && !observer) return;
    isScraping = false;
    
    if (observer) observer.disconnect();
    clearTimeout(endDetectionTimeout);
    observer = null;

    statusMessage = message || `Đã dừng. Tìm thấy ${videoData.length} video.`;
    sendMessageToPopup('scrapingFinished', { message: statusMessage });
}

// --- Lắng nghe lệnh từ Popup ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'startScraping') {
        startScraping(request.maxVideos);
        sendResponse({ status: "Bắt đầu..." });
    } else if (request.action === 'stopScraping') {
        stopScraping();
        sendResponse({ status: "Đang dừng..." });
    } else if (request.action === 'syncPopup') {
        sendResponse({
            data: videoData,
            isScraping: isScraping,
            statusMessage: statusMessage
        });
    }
    return true;
});