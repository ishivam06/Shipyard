Flow for upload service 

User sends repo URL
Backend:
Generates id
Clones repo → /out/{id}
Reads all files
Uploads to S3
Pushes job → Redis queue
Stores status in Redis
Frontend polls /status?id=xyz