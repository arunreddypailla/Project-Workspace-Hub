package org.projectsworkspace.hub;

import java.io.IOException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects")
@CrossOrigin(origins = {"http://localhost:5173", "http://127.0.0.1:5173"})
public class ProjectController {

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public byte[] getProjects() throws IOException {
        try (var input = new ClassPathResource("projects.json").getInputStream()) {
            return input.readAllBytes();
        }
    }
}
