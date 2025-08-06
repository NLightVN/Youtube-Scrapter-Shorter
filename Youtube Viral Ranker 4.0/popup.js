const startButton = document.getElementById('startButton');
const stopButton = document.getElementById('stopButton');
const maxVideosInput = document.getElementById('maxVideos');
const statusDiv = document.getElementById('status');
const resultsTable = document.getElementById('resultsTable');

// --- PHẦN MỚI: Yêu cầu dữ liệu ngay khi mở popup ---
document.addEventListener('DOMContentLoaded', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        // Gửi một tin nhắn "đồng bộ" tới content script
        // để lấy dữ liệu và trạng thái hiện tại.
        chrome.tabs.sendMessage(tabs[0].id, { action: 'syncPopup' }, (response) => {
            if (chrome.runtime.lastError) {
                // Lỗi này có thể xảy ra nếu content script chưa được tiêm
                // (ví dụ: người dùng mở popup ngay sau khi tải lại trang)
                console.warn("Không thể kết nối tới content script, có thể nó chưa sẵn sàng.");
                statusDiv.textContent = "Sẵn sàng. Vui lòng thử lại sau vài giây.";
                return;
            }
            
            // Cập nhật giao diện với dữ liệu nhận được
            if (response && response.data) {
                updateTable(response.data);
                statusDiv.textContent = response.statusMessage;
                if (response.isScraping) {
                    startButton.disabled = true;
                    stopButton.style.display = 'block';
                } else {
                    startButton.disabled = false;
                    stopButton.style.display = 'none';
                }
            }
        });
    });
});
// --- KẾT THÚC PHẦN MỚI ---


// Gửi yêu cầu bắt đầu quét
startButton.addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const maxVideos = parseInt(maxVideosInput.value, 10);
        chrome.tabs.sendMessage(tabs[0].id, { action: 'startScraping', maxVideos: maxVideos });
        startButton.disabled = true;
        stopButton.style.display = 'block';
    });
});

// Gửi yêu cầu dừng quét
stopButton.addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'stopScraping' });
    });
});

// Lắng nghe các bản cập nhật từ content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    switch (request.action) {
        case "updateStatus":
            statusDiv.textContent = request.message;
            break;
        case "updateResults":
            updateTable(request.data);
            break;
        case "scrapingFinished":
            statusDiv.textContent = request.message;
            startButton.disabled = false;
            stopButton.style.display = 'none';
            break;
    }
});

// Hàm cập nhật bảng kết quả
function updateTable(data) {
    if (!data) return;
    let tableHTML = `
      <table>
        <tr>
          <th>#</th><th>Tiêu đề Video</th><th>Viral Score</th><th>Lượt xem</th><th>Lượt Sub</th>
        </tr>
    `;
    data.forEach((video, index) => {
      tableHTML += `
        <tr>
          <td>${index + 1}</td>
          <td><a href="${video.link}" target="_blank" title="${video.title}">${video.title}</a></td>
          <td>${video.viralScore.toLocaleString()}</td>
          <td>${video.views.toLocaleString()}</td>
          <td>${video.subs.toLocaleString()}</td>
        </tr>
      `;
    });
    tableHTML += '</table>';
    resultsTable.innerHTML = tableHTML;
}