# RAG-Based Dataset Chatbot — Evaluation & Test Report

**Dataset**: `data/college_faq.csv` (22 raw rows -> 1 empty removed, 1 duplicate removed -> 20 clean searchable records)  
**Fallback Rule**: Returns `"I could not find this information in the provided dataset."` when context does not support the answer.

| # | Test Category | User Question | Expected Result | Actual Behavior & Grounding Check | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Factual | What courses are available? | Lists B.Tech, M.Tech, MBA, MCA, and B.Sc in Data Science. | Retrieved Row 1 (`Courses`) and listed all five programs accurately. | Pass |
| 2 | Factual | What is the admission eligibility for Computer Science? | States 10+2 PCM with >= 60% aggregate and JEE Main or entrance test. | Retrieved Row 2 (`Admissions`, score 0.868) and answered strictly from row text. | Pass |
| 3 | Factual | Does the college provide hostel facilities? | Confirms separate men/women hostels with Wi-Fi, 24/7 security, and mess. | Retrieved Row 7 (`Facilities`) and summarized hostel amenities accurately. | Pass |
| 4 | Paraphrased | Which academic programs can students study? | Semantic search matches Row 1 despite paraphrased phrasing. | Retrieved Row 1 (`Courses`, score 0.748) and listed all offered programs. | Pass |
| 5 | Paraphrased | Does the institution help students find jobs? | Matches Career & Placement Cell support (Row 8). | Retrieved Row 8 (`Placements`) detailing bootcamps, mock interviews, and campus drives. | Pass |
| 6 | Out-of-Dataset | What is the weather near the college today? | Rejected by similarity threshold; returns exact fallback sentence. | Top score 0.616 < 0.66 threshold; returned `"I could not find this information in the provided dataset."` | Pass |
| 7 | Grounding | Does the college offer international student scholarships? | Refuses because dataset only mentions domestic merit waivers. | Strict grounding prompt verified absence of international scholarships and returned exact fallback. | Pass |
| 8 | Paraphrased | Explain the admission procedure. | Matches Row 3 admission steps (online form, entrance exam, counseling, verification). | Retrieved Row 3 (`Admissions`) and presented the exact 4-step process. | Pass |
| 9 | Grounding | What is the hostel fee for international students? | Refuses because dataset mentions hostels without international hostel pricing. | Retrieved Row 7 (`Facilities`, score 0.746); LLM refused extrapolation and returned exact fallback. | Pass |
| 10 | Retrieval | What facilities does the college offer? | Retrieves campus facilities (library, robotics/AI labs, Wi-Fi, sports, clinic). | Retrieved Row 10 (`Facilities`) and listed campus amenities accurately. | Pass |
