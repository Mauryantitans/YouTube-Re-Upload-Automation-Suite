document.addEventListener('DOMContentLoaded', function() {
    const channelSelect = document.getElementById('channel-select');
    const videoUrlInput = document.getElementById('video-url');
    const pasteButton = document.getElementById('paste-button');
    const scheduleCheckbox = document.getElementById('schedule-checkbox');
    const datetimePicker = document.getElementById('datetime-picker');
    const startButton = document.getElementById('start-button');
    const logDiv = document.getElementById('log');
    const newChannelNameInput = document.getElementById('new-channel-name');
    const addChannelButton = document.getElementById('add-channel-button');

    function loadChannels() {
        // Clear existing options
        channelSelect.innerHTML = '';

        fetch('/api/channels')
            .then(response => response.json())
            .then(channels => {
                if (channels.length === 0) {
                    const option = document.createElement('option');
                    option.textContent = 'No channels found. Add one below.';
                    option.disabled = true;
                    channelSelect.appendChild(option);
                } else {
                    channels.forEach(channel => {
                        const option = document.createElement('option');
                        option.value = channel;
                        option.textContent = channel;
                        channelSelect.appendChild(option);
                    });
                }
            });
    }

    // Initial channel load
    loadChannels();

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

    // Add channel button
    addChannelButton.addEventListener('click', () => {
        const newChannelName = newChannelNameInput.value.trim();
        if (!newChannelName) {
            log('Please enter a name for the new channel.');
            return;
        }

        log(`Adding new channel: ${newChannelName}. Please check the console to complete the authentication.`);
        addChannelButton.disabled = true;

        fetch('/api/add_channel', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                channel_name: newChannelName,
            }),
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                log(`✅ Channel '${newChannelName}' added successfully!`);
                newChannelNameInput.value = '';
                loadChannels(); // Refresh channel list
            } else {
                log(`❌ Failed to add channel: ${data.error}`);
            }
        })
        .catch(error => {
            log(`❌ An error occurred: ${error}`);
        })
        .finally(() => {
            addChannelButton.disabled = false;
        });
    });


    // Start process button
    startButton.addEventListener('click', () => {
        const channel = channelSelect.value;
        const url = videoUrlInput.value;
        const scheduleTime = scheduleCheckbox.checked ? datetimePicker.value : null;

        if (!channel || channelSelect.disabled) {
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
