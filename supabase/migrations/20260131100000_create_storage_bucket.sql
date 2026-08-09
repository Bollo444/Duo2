-- Create the storage bucket for couple media
INSERT INTO storage.buckets (id, name, public)
VALUES ('couple-media', 'couple-media', true)
ON CONFLICT (id) DO NOTHING;

-- Policy to allow authenticated users to view files in the bucket
CREATE POLICY "Public Access"
ON storage.objects FOR SELECT
USING ( bucket_id = 'couple-media' );

-- Policy to allow authenticated users to upload files to the bucket
CREATE POLICY "Authenticated users can upload media"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'couple-media' AND
  auth.role() = 'authenticated'
);

-- Policy to allow users to update their own files (optional, but good practice)
CREATE POLICY "Users can update their own files"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'couple-media' AND
  auth.uid() = owner
);

-- Policy to allow users to delete their own files
CREATE POLICY "Users can delete their own files"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'couple-media' AND
  auth.uid() = owner
);
