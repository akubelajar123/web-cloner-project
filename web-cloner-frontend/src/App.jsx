import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button.jsx'
import { Input } from '@/components/ui/input.jsx'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx'
import { Badge } from '@/components/ui/badge.jsx'
import { Progress } from '@/components/ui/progress.jsx'
import { Trash2, Download, Globe, Clock, FileArchive, Loader2 } from 'lucide-react'
import './App.css'

const API_BASE = '/api'

function App() {
  const [url, setUrl] = useState('')
  const [isCloning, setIsCloning] = useState(false)
  const [jobs, setJobs] = useState([])
  const [currentJob, setCurrentJob] = useState(null)
  const [cloneStatus, setCloneStatus] = useState('idle') // idle, processing, completed, failed
  const [progressValue, setProgressValue] = useState(0)

  // Load jobs on component mount
  useEffect(() => {
    loadJobs()
  }, [])

  const loadJobs = async () => {
    try {
      const response = await fetch(`${API_BASE}/jobs`)
      const data = await response.json()
      if (data.jobs) {
        setJobs(data.jobs)
      }
    } catch (error) {
      console.error('Error loading jobs:', error)
    }
  }

  const handleClone = async () => {
    if (!url.trim()) return

    setIsCloning(true)
    setCurrentJob(null)
    setCloneStatus('processing')
    setProgressValue(0)

    // Simulate progress
    let currentProgress = 0;
    const interval = setInterval(() => {
      currentProgress += 10;
      if (currentProgress <= 90) {
        setProgressValue(currentProgress);
      } else {
        clearInterval(interval);
      }
    }, 500);

    try {
      const response = await fetch(`${API_BASE}/clone`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: url.trim() }),
      })

      const data = await response.json()

      if (response.ok) {
        setCurrentJob(data)
        setUrl('')
        setCloneStatus('completed')
        setProgressValue(100)
        await loadJobs() // Refresh jobs list
      } else {
        alert(`Error: ${data.error}`)
        setCloneStatus('failed')
        setProgressValue(0)
      }
    } catch (error) {
      alert(`Network error: ${error.message}`)
      setCloneStatus('failed')
      setProgressValue(0)
    } finally {
      setIsCloning(false)
      clearInterval(interval);
    }
  }

  const handleDownload = (jobId, filename) => {
    const downloadUrl = `${API_BASE}/download/${jobId}`
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleDelete = async (jobId) => {
    if (!confirm('Are you sure you want to delete this job?')) return

    try {
      const response = await fetch(`${API_BASE}/jobs/${jobId}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        await loadJobs() // Refresh jobs list
      } else {
        const data = await response.json()
        alert(`Error: ${data.error}`)
      }
    } catch (error) {
      alert(`Network error: ${error.message}`)
    }
  }

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const formatDate = (isoString) => {
    return new Date(isoString).toLocaleString()
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center mb-4">
            <Globe className="h-12 w-12 text-blue-600 mr-3" />
            <h1 className="text-4xl font-bold text-slate-800">Web Cloner</h1>
          </div>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            Clone any website with all its assets. Download complete websites as ZIP files for offline viewing or backup.
          </p>
        </div>

        {/* Clone Form */}
        <Card className="max-w-2xl mx-auto mb-8">
          <CardHeader>
            <CardTitle className="flex items-center">
              <Globe className="h-5 w-5 mr-2" />
              Clone Website
            </CardTitle>
            <CardDescription>
              Enter a URL to clone the website with all its assets
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-4">
              <Input
                type="url"
                placeholder="https://example.com"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={isCloning}
                className="flex-1"
                onKeyPress={(e) => e.key === 'Enter' && handleClone()}
              />
              <Button 
                onClick={handleClone} 
                disabled={isCloning || !url.trim()}
                className="px-8"
              >
                {isCloning ? (
                  <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Cloning...</>
                ) : (
                  'Clone'
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Current Job Progress */}
        {cloneStatus === 'processing' && (
          <Card className="max-w-2xl mx-auto mb-8">
            <CardContent className="pt-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Cloning in progress...</span>
                  <Badge variant="secondary">{progressValue}%</Badge>
                </div>
                <Progress value={progressValue} className="w-full" />
                <p className="text-sm text-slate-600">
                  This may take a few minutes depending on the website size.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Current Job Result */}
        {cloneStatus === 'completed' && currentJob && (
          <Card className="max-w-2xl mx-auto mb-8 border-green-200 bg-green-50">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <FileArchive className="h-8 w-8 text-green-600" />
                  <div>
                    <h3 className="font-semibold text-green-800">Clone Completed!</h3>
                    <p className="text-sm text-green-600">{currentJob.filename}</p>
                    <p className="text-xs text-green-500">{formatFileSize(currentJob.file_size)}</p>
                  </div>
                </div>
                <Button 
                  onClick={() => handleDownload(currentJob.job_id, currentJob.filename)}
                  className="bg-green-600 hover:bg-green-700"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Cloning Failed */}
        {cloneStatus === 'failed' && (
          <Card className="max-w-2xl mx-auto mb-8 border-red-200 bg-red-50">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Loader2 className="h-8 w-8 text-red-600 animate-spin" />
                  <div>
                    <h3 className="font-semibold text-red-800">Cloning Failed!</h3>
                    <p className="text-sm text-red-600">Please check the URL and try again.</p>
                  </div>
                </div>
                <Button 
                  onClick={() => setCloneStatus('idle')}
                  className="bg-red-600 hover:bg-red-700"
                >
                  Try Again
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Jobs History */}
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl font-bold text-slate-800 mb-6 flex items-center">
            <Clock className="h-6 w-6 mr-2" />
            Recent Clones
          </h2>
          
          {jobs.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-center">
                <FileArchive className="h-12 w-12 text-slate-400 mx-auto mb-4" />
                <p className="text-slate-500">No clones yet. Start by cloning your first website!</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4">
              {jobs.map((job) => (
                <Card key={job.job_id} className="hover:shadow-md transition-shadow">
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-4">
                        <FileArchive className="h-8 w-8 text-blue-600" />
                        <div>
                          <h3 className="font-semibold text-slate-800">{job.filename}</h3>
                          <p className="text-sm text-slate-600">{formatFileSize(job.file_size)}</p>
                          <p className="text-xs text-slate-500">{formatDate(job.created_at)}</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownload(job.job_id, job.filename)}
                        >
                          <Download className="h-4 w-4 mr-1" />
                          Download
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDelete(job.job_id)}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="text-center mt-16 text-slate-500">
          <p>Built with React, Flask, and Puppeteer</p>
        </div>
      </div>
    </div>
  )
}

export default App

