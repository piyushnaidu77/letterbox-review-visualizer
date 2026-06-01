# Letterboxd Movie Database - Neo4j Graph Visualization

A D3.js-powered web application for exploring and visualizing a Letterboxd movie database stored in Neo4j.

## 1. Data Choice

We chose the **Letterboxd** dataset for this project. Letterboxd is a social film discovery platform where users can log, rate, and review films, as well as create curated lists.

**Why this dataset?**

- **Rich relationships**: The data naturally forms a graph with Users, Movies, Reviews, and Lists all interconnected
- **Real-world relevance**: Movie recommendation systems are a classic use case for graph databases
- **Variety of queries**: The dataset supports diverse query types - from simple lookups to complex recommendation algorithms
- **Personal interest**: As film enthusiasts, exploring movie data and discovering viewing patterns was engaging

The dataset includes:

- **Movies** with metadata (title, director, release year, genre, runtime, studio, plot, poster)
- **Users** with usernames and display names
- **Reviews** containing ratings (1-5 stars), review text, and dates
- **Lists** - user-curated collections of movies

## 2. Process

### Data Loading

The data was loaded into Neo4j from CSV files using Cypher `LOAD CSV` statements. The loading process involved:

1. **Creating constraints** for unique identifiers (movieid, username, listid)
2. **Loading nodes** (Movie, User, Review, List) from their respective CSV files
3. **Creating relationships** (WATCHED, HAS_REVIEW, OWNS, CONTAINS) to connect the nodes

### Challenges Encountered

- **Neo4j Integer Objects**: When querying data, Neo4j returns Integer objects instead of native JavaScript numbers. This caused issues where release years displayed as `[object Object]`. We solved this by implementing a `convertNeo4jProperties()` function that detects and converts Neo4j integers to JS numbers.
- **Computed Values**: Aggregated values like `AVG(rating)` weren't automatically attached to nodes in the visualization. We added server-side logic to detect scalar values in query results and attach them to the appropriate node properties.
- **Query Result Limits**: Some queries returned thousands of nodes, causing browser performance issues. We standardized all queries to include `LIMIT 200` and used sampling techniques (e.g., `collect(m)[0..3]`) for aggregation queries.

## 3. Volume

![Number of Nodes](screenshots/1765853116254.png)

![Number of Relationships](screenshots/1765853210076.png)

## 4. Variety - Interesting Queries

### Query 1: Top 10 Highest Rated Movies (with 100+ ratings)

Find the best-rated movies that have statistical significance (at least 100 user ratings).

```cypher
MATCH (m:Movie)<-[w:WATCHED]-(u:User) 
WITH m, AVG(w.rating) AS avgRating, COUNT(u) AS ratingCount 
WHERE ratingCount >= 100 
ORDER BY avgRating DESC LIMIT 10 
RETURN m, avgRating
```

![Top 10 Highest Rated Movies](screenshots/query1-top-rated.png)

---

### Query 2: Bottom 10 Worst Rated Movies (with 100+ ratings)

Find the lowest-rated movies, filtering out those with too few ratings to be meaningful.

```cypher
MATCH (m:Movie)<-[w:WATCHED]-(u:User) 
WITH m, AVG(w.rating) AS avgRating, COUNT(u) AS ratingCount 
WHERE avgRating > 0 AND ratingCount >= 100 
ORDER BY avgRating ASC LIMIT 10 
RETURN m, avgRating
```

![Bottom 10 Worst Rated Movies](screenshots/query2-worst-rated.png)

---

### Query 3: Movie Recommendations Based on Co-Listed Films

A collaborative filtering recommendation system: if you liked "Chungking Express", find movies that frequently appear in the same user-curated lists.

```cypher
MATCH (target:Movie {title: 'Chungking Express'})<-[:CONTAINS]-(l:List)-[:CONTAINS]->(rec:Movie) 
WHERE rec.title <> 'Chungking Express' 
WITH rec, COUNT(DISTINCT l) AS sharedLists 
ORDER BY sharedLists DESC LIMIT 15 
RETURN rec, sharedLists
```

![Chungking Express Recommendations](screenshots/query3-recommendations.png)

---

### Query 4: Comic Books & Superheroes List with Average Ratings

Display all movies in a specific curated list along with their computed average user ratings.

```cypher
MATCH (m:Movie)<-[r2:WATCHED]-(u:User) 
WITH m, AVG(r2.rating) AS rating 
MATCH (l:List {listid: 'screeningnotes-comic-books-superheroes'})-[r1:CONTAINS]->(m:Movie) 
RETURN l, r1, m, rating LIMIT 200
```

![Comic Books & Superheroes List](screenshots/query4-superhero-list.png)

---

### Query 5: Movies with "Cringe" in Reviews

Find movies that have reviews containing the word "cringe", ordered by how many such reviews they have.

```cypher
MATCH (m:Movie)-[r1:HAS_REVIEW]->(r:Review) 
WHERE r.review =~ '(?i).*cringe.*' 
WITH m, collect({rel: r1, review: r}) AS reviews, count(r) AS cringeCount 
ORDER BY cringeCount DESC LIMIT 10 
UNWIND reviews AS rev 
RETURN m, rev.rel AS r1, rev.review AS r, cringeCount
```

![Movies with Cringe Reviews](screenshots/query5-cringe-reviews.png)

---

### Query 6: russman's Lists Containing "2001: A Space Odyssey"

Find all lists created by a specific user that contain a particular movie.

```cypher
MATCH (u:User {username: 'russman'})-[r1:OWNS]->(l:List)-[r2:CONTAINS]->(m:Movie {title: '2001: A Space Odyssey'}) 
RETURN u, r1, l, r2, m LIMIT 200
```

![russman's 2001 Lists](screenshots/query6-russman-2001.png)

## 5. Bells and Whistles

### Indices
We created indices in the Neo4j databases to speed up loading the data. The indices were created using:
1) Index for Users:
```cypher
CREATE INDEX node_index_user
FOR (u: User)
ON (u.username);
```

2) Index for Movies:
```cypher
CREATE INDEX node_index_movieid
FOR (m: Movie)
ON (m.movieid);
```

3) Index for Lists:
```cypher
CREATE INDEX node_index_listid
FOR (l: List)
ON (l.listid);
```

4) All indices used in the database:
```cypher
SHOW INDEXES;
```
<img width="1181" height="349" alt="image" src="https://github.com/user-attachments/assets/22798337-f25f-470b-b0ea-bab4370f80f0" />



### What We're Most Proud Of

1. **Collaborative Filtering Recommendations**: We implemented a movie recommendation system that finds films frequently co-listed with a target movie. This helps users discover similar films based on community curation patterns.
2. **Computed Value Display**: The app dynamically attaches computed values (like `avgRating`, `sharedLists`, `cringeCount`) to nodes in the visualization. When you hover over or click a movie node, you see not just its properties but also any aggregated metrics from the query.
3. **Interactive D3.js Visualization**:

   - **Hover tooltips** with quick info
   - **Click-to-expand info panel** with full details including movie posters
4. **Preset Query Dropdown**: Instead of requiring users to write Cypher, we provide 14 curated queries organized into logical categories (User Activity, Lists, Shared Interests, Reviews & Ratings, Recommendations).
5. **Statistical Significance Filtering**: Our "Top/Bottom Rated" queries require a minimum of 100 ratings, preventing obscure movies with few ratings from dominating results.
6. **Modern UI/UX**: Dark theme with gradient accents, Font Awesome icons, responsive layout, loading indicators, and error handling.

### What Differentiates Our Project

- **Real recommendation engine**: Used graph traversal to generate movie suggestions
- **Aggregation queries**: Computing averages, counts, and scores rather than pre-computed values
- **Text search with regex**: Finding reviews containing specific words using Cypher pattern matching
- **Multi hop queries**: Traversing User→List→Movie and User→Watched→Movie→Review paths

---

## Running the Application

1. Ensure Neo4j is running with the `letterboxd` database
2. Install dependencies: `npm install`
3. Start the server: `node index.js`
4. Open http://localhost:3000 in your browser

## Technologies Used

- **Neo4j** - Graph database
- **Node.js + Express** - Backend server
- **D3.js v7** - Graph visualization
- **HTML/CSS/JavaScript** - Frontend
