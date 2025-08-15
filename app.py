import os
import json
import pickle
import subprocess
import glob
import pytz
from datetime import datetime
from flask import Flask, render_template, request, jsonify, url_for
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload
from google_auth_oauthlib.flow import InstalledAppFlow

# Load configuration
CONFIG_FILE = "config.json"

def load_config():
    with open(CONFIG_FILE, "r") as f:
        return json.load(f)

config = load_config()
CLIENT_SECRET_FILE = config["CLIENT_SECRET_FILE"]
TOKENS_DIR = config["TOKENS_DIR"]
DOWNLOAD_FOLDER = config["DOWNLOAD_FOLDER"]
USER_TIMEZONE = config.get("TIMEZONE", "UTC")
SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]

# Ensure tokens directory exists
os.makedirs(TOKENS_DIR, exist_ok=True)
os.makedirs(DOWNLOAD_FOLDER, exist_ok=True)

app = Flask(__name__)

def list_channels():
    return [f.split(".pickle")[0] for f in os.listdir(TOKENS_DIR) if f.endswith(".pickle")]

def authenticate_youtube(channel_name):
    token_path = os.path.join(TOKENS_DIR, f"{channel_name}.pickle")
    if os.path.exists(token_path):
        with open(token_path, "rb") as token_file:
            credentials = pickle.load(token_file)
    else:
        flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRET_FILE, SCOPES)
        credentials = flow.run_local_server(port=8080)
        with open(token_path, "wb") as token_file:
            pickle.dump(credentials, token_file)
    return build("youtube", "v3", credentials=credentials)

def download_video(youtube_url):
    video_id = youtube_url.split("v=")[-1]
    command = [
        "yt-dlp", "--write-info-json", "--write-thumbnail", "--merge-output-format", "mp4",
        "-o", os.path.join(DOWNLOAD_FOLDER, "%(id)s.%(ext)s"), youtube_url
    ]

    try:
        subprocess.run(command, check=True)
    except subprocess.CalledProcessError:
        return None, None, None

    metadata_file = os.path.join(DOWNLOAD_FOLDER, f"{video_id}.info.json")
    if not os.path.exists(metadata_file):
        return None, None, None

    with open(metadata_file, "r", encoding="utf-8") as f:
        metadata = json.load(f)

    video_files = glob.glob(os.path.join(DOWNLOAD_FOLDER, f"{video_id}.*"))
    video_file = next((f for f in video_files if f.endswith(('.mp4', '.mkv', '.webm'))), None)
    thumbnail_file = next((f for f in video_files if f.endswith(('.jpg', '.png', '.webp'))), None)

    return video_file, metadata, thumbnail_file

def upload_video(channel_name, video_file, metadata, thumbnail_file, schedule_time_str):
    youtube = authenticate_youtube(channel_name)

    schedule_time = None
    if schedule_time_str:
        local_time = datetime.fromisoformat(schedule_time_str)
        local_tz = pytz.timezone(USER_TIMEZONE)
        localized_time = local_tz.localize(local_time)
        schedule_time = localized_time.astimezone(pytz.utc)

    body = {
        "snippet": {
            "title": metadata.get("title", "Untitled Video"),
            "description": metadata.get("description", "") + "\n\n⚠ Fair use disclaimer.",
            "tags": metadata.get("tags", []),
            "categoryId": str(metadata.get("category", 22)),
        },
        "status": {"privacyStatus": "private" if schedule_time else "public"}
    }

    if schedule_time:
        body["status"]["publishAt"] = schedule_time.isoformat()

    try:
        request = youtube.videos().insert(
            part="snippet,status",
            body=body,
            media_body=MediaFileUpload(video_file, chunksize=-1, resumable=True)
        )

        response = request.execute()
        video_id = response["id"]

        if thumbnail_file:
            youtube.thumbnails().set(videoId=video_id, media_body=MediaFileUpload(thumbnail_file)).execute()

        return {"success": True, "videoId": video_id}
    except Exception as e:
        return {"success": False, "error": str(e)}

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/channels")
def get_channels():
    return jsonify(list_channels())

@app.route("/api/add_channel", methods=["POST"])
def add_channel():
    data = request.json
    channel_name = data.get("channel_name")
    if not channel_name:
        return jsonify({"success": False, "error": "Channel name is required."}), 400

    try:
        authenticate_youtube(channel_name)
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/upload", methods=["POST"])
def handle_upload():
    data = request.json
    channel_name = data.get("channel")
    youtube_url = data.get("url")
    schedule_time_str = data.get("scheduleTime")

    if not youtube_url:
        return jsonify({"success": False, "error": "Please enter a YouTube video URL."}), 400

    video_file, metadata, thumbnail_file = download_video(youtube_url)

    if not video_file or not metadata:
        return jsonify({"success": False, "error": "Failed to download video."}), 500

    result = upload_video(channel_name, video_file, metadata, thumbnail_file, schedule_time_str)

    # Clean up downloaded files
    os.remove(video_file)
    os.remove(os.path.join(DOWNLOAD_FOLDER, f"{metadata['id']}.info.json"))
    if thumbnail_file:
        os.remove(thumbnail_file)

    return jsonify(result)


if __name__ == "__main__":
    app.run(debug=True)
