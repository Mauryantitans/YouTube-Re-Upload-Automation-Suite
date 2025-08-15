document.addEventListener('DOMContentLoaded', function() {
    const channelSelect = document.getElementById('channel-select');
    const videoUrlInput = document.getElementById('video-url');
    const pasteButton = document.getElementById('paste-button');
    const scheduleCheckbox = document.getElementById('schedule-checkbox');
    const datetimePicker = document.getElementById('datetime-picker');
    const startButton = document.getElementById('start-button');
    const logDiv = document.getElementById('log');

    // Fetch channels and populate the dropdown
    fetch('/api/channels')
        .then(response => response.json())
        .then(channels => {
            channels.forEach(channel => {
                const option = document.createElement('option');
                option.value = channel;
                option.textContent = channel;
                channelSelect.appendChild(option);
            });
        });

    // Paste button functionality
    pasteButton.addEventListener('click', () => {
        navigator.clipboard.readText()
            .then(text => {
                videoUrlInput.value = text;
            })
            .catch(err => {
                log('Failed to read clipboard contents: ' + err);
            });
    });

    // Toggle datetime picker
    scheduleCheckbox.addEventListener('change', () => {
        datetimePicker.disabled = !scheduleCheckbox.checked;
    });

    // Start process button
    startButton.addEventListener('click', () => {
        const channel = channelSelect.value;
        const url = videoUrlInput.value;
        const scheduleTime = scheduleCheckbox.checked ? datetimePicker.value : null;

        if (!channel) {
            log('Please select a channel.');
            return;
        }

        if (!url) {
            log('Please enter a video URL.');
            return;
        }

        log('Starting process...');
        startButton.disabled = true;

        fetch('/api/upload', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                channel: channel,
                url: url,
                scheduleTime: scheduleTime,
            }),
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                log(`✅ Video uploaded successfully: https://www.youtube.com/watch?v=${data.videoId}`);
            } else {
                log(`❌ Upload failed: ${data.error}`);
            }
        })
        .catch(error => {
            log(`❌ An error occurred: ${error}`);
        })
        .finally(() => {
            startButton.disabled = false;
        });
    });

    function log(message) {
        const p = document.createElement('p');
        p.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
        logDiv.appendChild(p);
        logDiv.scrollTop = logDiv.scrollHeight;
    }
});
