import os
import sys
import subprocess
import uuid
import zipfile
import shutil
from datetime import datetime
from flask import Blueprint, request, jsonify, send_file
from flask_cors import cross_origin

cloner_bp = Blueprint('cloner', __name__)

# Directory untuk menyimpan hasil kloning
CLONE_OUTPUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'clone_output')
CLONER_SCRIPT_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), 'cloner_script.js')

# Pastikan directory output ada
os.makedirs(CLONE_OUTPUT_DIR, exist_ok=True)

@cloner_bp.route('/clone', methods=['POST'])
@cross_origin()
def clone_website():
    try:
        data = request.get_json()
        if not data or 'url' not in data:
            return jsonify({'error': 'URL is required'}), 400
        
        url = data['url']
        
        # Validasi URL
        if not url.startswith(('http://', 'https://')):
            url = 'https://' + url
        
        # Generate unique ID untuk job ini
        job_id = str(uuid.uuid4())
        
        # Path untuk output job ini
        job_output_dir = os.path.join(CLONE_OUTPUT_DIR, job_id)
        os.makedirs(job_output_dir, exist_ok=True)
        
        # Jalankan script kloning
        try:
            # Set environment variables untuk script
            env = os.environ.copy()
            env['OUTPUT_DIR'] = job_output_dir
            
            # Jalankan node script
            result = subprocess.run([
                'node', CLONER_SCRIPT_PATH, url
            ], 
            capture_output=True, 
            text=True, 
            timeout=300,  # 5 menit timeout
            env=env,
            cwd=job_output_dir
            )
            
            if result.returncode != 0:
                return jsonify({
                    'error': 'Cloning failed',
                    'details': result.stderr
                }), 500
            
            # Cari file ZIP yang dihasilkan
            zip_files = [f for f in os.listdir(job_output_dir) if f.endswith('.zip')]
            
            if not zip_files:
                return jsonify({'error': 'No ZIP file generated'}), 500
            
            zip_file_path = os.path.join(job_output_dir, zip_files[0])
            
            # Get file size
            file_size = os.path.getsize(zip_file_path)
            
            return jsonify({
                'success': True,
                'job_id': job_id,
                'filename': zip_files[0],
                'file_size': file_size,
                'url': url,
                'timestamp': datetime.now().isoformat()
            })
            
        except subprocess.TimeoutExpired:
            return jsonify({'error': 'Cloning timeout (5 minutes)'}), 408
        except Exception as e:
            return jsonify({'error': f'Cloning error: {str(e)}'}), 500
            
    except Exception as e:
        return jsonify({'error': f'Server error: {str(e)}'}), 500

@cloner_bp.route('/download/<job_id>', methods=['GET'])
@cross_origin()
def download_clone(job_id):
    try:
        job_output_dir = os.path.join(CLONE_OUTPUT_DIR, job_id)
        
        if not os.path.exists(job_output_dir):
            return jsonify({'error': 'Job not found'}), 404
        
        # Cari file ZIP
        zip_files = [f for f in os.listdir(job_output_dir) if f.endswith('.zip')]
        
        if not zip_files:
            return jsonify({'error': 'ZIP file not found'}), 404
        
        zip_file_path = os.path.join(job_output_dir, zip_files[0])
        
        return send_file(
            zip_file_path,
            as_attachment=True,
            download_name=zip_files[0],
            mimetype='application/zip'
        )
        
    except Exception as e:
        return jsonify({'error': f'Download error: {str(e)}'}), 500

@cloner_bp.route('/jobs', methods=['GET'])
@cross_origin()
def list_jobs():
    try:
        jobs = []
        
        for job_id in os.listdir(CLONE_OUTPUT_DIR):
            job_dir = os.path.join(CLONE_OUTPUT_DIR, job_id)
            if os.path.isdir(job_dir):
                zip_files = [f for f in os.listdir(job_dir) if f.endswith('.zip')]
                if zip_files:
                    zip_path = os.path.join(job_dir, zip_files[0])
                    stat = os.stat(zip_path)
                    
                    jobs.append({
                        'job_id': job_id,
                        'filename': zip_files[0],
                        'file_size': stat.st_size,
                        'created_at': datetime.fromtimestamp(stat.st_ctime).isoformat()
                    })
        
        # Sort by creation time (newest first)
        jobs.sort(key=lambda x: x['created_at'], reverse=True)
        
        return jsonify({'jobs': jobs})
        
    except Exception as e:
        return jsonify({'error': f'Error listing jobs: {str(e)}'}), 500

@cloner_bp.route('/jobs/<job_id>', methods=['DELETE'])
@cross_origin()
def delete_job(job_id):
    try:
        job_output_dir = os.path.join(CLONE_OUTPUT_DIR, job_id)
        
        if not os.path.exists(job_output_dir):
            return jsonify({'error': 'Job not found'}), 404
        
        # Hapus directory job
        shutil.rmtree(job_output_dir)
        
        return jsonify({'success': True, 'message': 'Job deleted successfully'})
        
    except Exception as e:
        return jsonify({'error': f'Delete error: {str(e)}'}), 500

