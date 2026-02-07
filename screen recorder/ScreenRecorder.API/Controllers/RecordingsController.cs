using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Http;
using System;
using System.IO;
using System.Threading.Tasks;
using System.Collections.Generic;
using System.Linq;

namespace ScreenRecorder.API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class RecordingsController : ControllerBase
    {
        private readonly string _uploadPath;

        public RecordingsController(IWebHostEnvironment env)
        {
            _uploadPath = Path.Combine(env.WebRootPath, "uploads");
            if (!Directory.Exists(_uploadPath))
            {
                Directory.CreateDirectory(_uploadPath);
            }
        }

        [HttpPost]
        public async Task<IActionResult> Upload(IFormFile file)
        {
            if (file == null || file.Length == 0)
                return BadRequest("No file uploaded.");

            var fileName = $"recording-{DateTime.Now:yyyyMMddHHmmss}.webm";
            var filePath = Path.Combine(_uploadPath, fileName);

            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            return Ok(new { fileName, url = $"/uploads/{fileName}" });
        }

        [HttpGet]
        public IActionResult GetRecordings()
        {
            if (!Directory.Exists(_uploadPath))
                return Ok(new List<object>());

            var files = Directory.GetFiles(_uploadPath, "*.webm")
                                 .Select(f => new FileInfo(f))
                                 .OrderByDescending(f => f.CreationTime)
                                 .Select(f => new 
                                 {
                                     fileName = f.Name,
                                     url = $"/uploads/{f.Name}",
                                     size = f.Length,
                                     date = f.CreationTime
                                 });

            return Ok(files);
        }
    }
}
